import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  real,
  boolean,
  jsonb,
  date,
  smallint,
  uniqueIndex,
  index,
  primaryKey,
  customType,
} from "drizzle-orm/pg-core";

/**
 * Data model. Every user-owned table carries `user_id` with ON DELETE CASCADE,
 * and every query in src/server/** filters by the authenticated user's id.
 */

const id = () => uuid("id").primaryKey().defaultRandom();
const userRef = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

// ───────────────────────── Identity ─────────────────────────
export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull().default(""),
  createdAt: createdAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 of the session token; the raw token only lives in the cookie. */
    id: text("id").primaryKey(),
    userId: userRef(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export type NotificationPrefs = {
  dailyGoal: boolean;
  exams: boolean;
  reviews: boolean;
  tasks: boolean;
  achievements: boolean;
  streak: boolean;
  browserPush: boolean;
  reminderTime: string; // "HH:MM"
};

export type ScrolySettings = {
  enabled: boolean;
  intervalMinutes: number;
  quietStart: string; // "HH:MM"
  quietEnd: string;
  dailyScrollLimitMinutes: number;
};

/** Minutes available for study per weekday, index 0 = Sunday. */
export type WeeklyAvailability = [number, number, number, number, number, number, number];

export const preferences = pgTable("preferences", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  locale: text("locale").notNull().default("he"),
  theme: text("theme").notNull().default("system"),
  grade: text("grade"),
  dailyGoalMinutes: integer("daily_goal_minutes").notNull().default(45),
  availability: jsonb("availability").$type<WeeklyAvailability>().notNull().default([60, 60, 60, 60, 60, 30, 0]),
  learningGoals: text("learning_goals").notNull().default(""),
  learningStyle: text("learning_style").notNull().default(""),
  onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
  notifications: jsonb("notifications").$type<NotificationPrefs>().notNull().default({
    dailyGoal: true,
    exams: true,
    reviews: true,
    tasks: true,
    achievements: true,
    streak: true,
    browserPush: false,
    reminderTime: "17:00",
  }),
  scroly: jsonb("scroly").$type<ScrolySettings>().notNull().default({
    enabled: false,
    intervalMinutes: 20,
    quietStart: "22:00",
    quietEnd: "07:00",
    dailyScrollLimitMinutes: 60,
  }),
  timezone: text("timezone").notNull().default("Asia/Jerusalem"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ───────────────────────── Curriculum ─────────────────────────
export const subjects = pgTable(
  "subjects",
  {
    id: id(),
    userId: userRef(),
    name: text("name").notNull(),
    color: text("color").notNull().default("indigo"),
    /** Drives the learning-methods engine: math | english | history | biology | physics | language | other */
    kind: text("kind").notNull().default("other"),
    difficulty: smallint("difficulty").notNull().default(3),
    createdAt: createdAt(),
  },
  (t) => [index("subjects_user_idx").on(t.userId)],
);

export const topics = pgTable(
  "topics",
  {
    id: id(),
    userId: userRef(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    difficulty: smallint("difficulty").notNull().default(3),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("topics_user_idx").on(t.userId), index("topics_subject_idx").on(t.subjectId)],
);

export type MistakeTally = Record<string, number>;

export const topicMastery = pgTable(
  "topic_mastery",
  {
    topicId: uuid("topic_id")
      .primaryKey()
      .references(() => topics.id, { onDelete: "cascade" }),
    userId: userRef(),
    /** 0..100 blended estimate of understanding */
    understanding: real("understanding").notNull().default(0),
    attempts: integer("attempts").notNull().default(0),
    /** Sum of event scores (0..1 each), so partial results count. */
    correct: real("correct").notNull().default(0),
    /** Exponentially weighted recent accuracy 0..1 */
    recentAccuracy: real("recent_accuracy").notNull().default(0),
    /** Self-reported confidence 0..100 (from flashcard ratings / quiz confidence) */
    confidence: real("confidence").notNull().default(0),
    /** Estimated memory stability in days (drives forgetting curve) */
    stabilityDays: real("stability_days").notNull().default(1),
    /** Highest cognitive level demonstrated: none | recall | understand | apply | transfer */
    level: text("level").notNull().default("none"),
    levelScores: jsonb("level_scores")
      .$type<Record<string, { attempts: number; correct: number }>>()
      .notNull()
      .default({}),
    mistakes: jsonb("mistakes").$type<MistakeTally>().notNull().default({}),
    lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    /** Number of consecutive failures — triggers a change of teaching approach */
    failStreak: integer("fail_streak").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("mastery_user_idx").on(t.userId)],
);

// ───────────────────────── Projects ─────────────────────────
/** A multi-step project broken into tasks per subject, with weekly study hours placed in the timetable. */
export const projects = pgTable(
  "projects",
  {
    id: id(),
    userId: userRef(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    dueDate: date("due_date"),
    createdAt: createdAt(),
  },
  (t) => [index("projects_user_idx").on(t.userId)],
);

// ───────────────────────── Notebooks ─────────────────────────
/** A notebook the student writes in: a cover (subject name, color, sticker) and pages. */
export const notebooks = pgTable(
  "notebooks",
  {
    id: id(),
    userId: userRef(),
    subjectId: uuid("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    /** The name on the cover, usually the subject's name. */
    title: text("title").notNull(),
    subtitle: text("subtitle").notNull().default(""),
    color: text("color").notNull().default("indigo"),
    emoji: text("emoji").notNull().default(""),
    /** lines | grid | blank */
    paper: text("paper").notNull().default("lines"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notebooks_user_idx").on(t.userId)],
);

export const notebookPages = pgTable(
  "notebook_pages",
  {
    id: id(),
    userId: userRef(),
    notebookId: uuid("notebook_id")
      .notNull()
      .references(() => notebooks.id, { onDelete: "cascade" }),
    title: text("title").notNull().default(""),
    content: text("content").notNull().default(""),
    position: integer("position").notNull().default(0),
    /** The browser tab that saved last: tells another device's changes from this one's own. */
    savedBy: text("saved_by"),
    /** The last change that arrived from each tab, so one that comes twice or late is recognised. */
    seen: jsonb("seen").$type<Record<string, number>>().notNull().default({}),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notebook_pages_notebook_idx").on(t.notebookId, t.position)],
);

/** Raw bytes (Postgres bytea). */
const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (v) => Buffer.from(v),
});

/** Images and files placed on notebook pages. Served only to their owner. */
export const notebookFiles = pgTable(
  "notebook_files",
  {
    id: id(),
    userId: userRef(),
    notebookId: uuid("notebook_id")
      .notNull()
      .references(() => notebooks.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    mediaType: text("media_type").notNull(),
    size: integer("size").notNull(),
    data: bytea("data").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("notebook_files_user_idx").on(t.userId), index("notebook_files_notebook_idx").on(t.notebookId)],
);

// ───────────────────────── Schedule ─────────────────────────
export const timetableSlots = pgTable(
  "timetable_slots",
  {
    id: id(),
    userId: userRef(),
    dayOfWeek: smallint("day_of_week").notNull(), // 0 = Sunday
    startTime: text("start_time").notNull(), // HH:MM
    endTime: text("end_time").notNull(),
    title: text("title").notNull(),
    subjectId: uuid("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    /** school | study | commitment */
    kind: text("kind").notNull().default("school"),
    location: text("location").notNull().default(""),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [index("slots_user_idx").on(t.userId)],
);

export const exams = pgTable(
  "exams",
  {
    id: id(),
    userId: userRef(),
    subjectId: uuid("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    date: date("date").notNull(),
    topicIds: jsonb("topic_ids").$type<string[]>().notNull().default([]),
    notes: text("notes").notNull().default(""),
    targetScore: integer("target_score"),
    resultScore: integer("result_score"),
    createdAt: createdAt(),
  },
  (t) => [index("exams_user_idx").on(t.userId)],
);

export const tasks = pgTable(
  "tasks",
  {
    id: id(),
    userId: userRef(),
    title: text("title").notNull(),
    /** homework | project | study | review | other */
    kind: text("kind").notNull().default("other"),
    subjectId: uuid("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    topicId: uuid("topic_id").references(() => topics.id, { onDelete: "set null" }),
    dueDate: date("due_date"),
    /** 1 high, 2 medium, 3 low */
    priority: smallint("priority").notNull().default(2),
    /** 1-3-5 sizing: big | medium | small */
    size: text("size").notNull().default("medium"),
    estimatedMinutes: integer("estimated_minutes").notNull().default(30),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    /** manual | plan */
    source: text("source").notNull().default("manual"),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [index("tasks_user_idx").on(t.userId)],
);

export type PlanItem = {
  id: string;
  kind: "review_cards" | "practice" | "learn" | "exam_prep" | "task" | "blurting" | "feynman" | "recall";
  title: string;
  minutes: number;
  topicId?: string | null;
  subjectId?: string | null;
  taskId?: string | null;
  method: string;
  reasons: string[];
  size: "big" | "medium" | "small";
  priority: number;
  href: string;
  done?: boolean;
};

export const dailyPlans = pgTable(
  "daily_plans",
  {
    id: id(),
    userId: userRef(),
    date: date("date").notNull(),
    items: jsonb("items").$type<PlanItem[]>().notNull().default([]),
    budgetMinutes: integer("budget_minutes").notNull().default(0),
    summary: text("summary").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("daily_plans_user_date").on(t.userId, t.date)],
);

export const studySessions = pgTable(
  "study_sessions",
  {
    id: id(),
    userId: userRef(),
    subjectId: uuid("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    topicId: uuid("topic_id").references(() => topics.id, { onDelete: "set null" }),
    method: text("method").notNull().default("general"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    durationMinutes: integer("duration_minutes").notNull(),
    focusRating: smallint("focus_rating"),
    notes: text("notes").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("study_user_idx").on(t.userId, t.startedAt)],
);

// ───────────────────────── Library ─────────────────────────
export const folders = pgTable(
  "folders",
  {
    id: id(),
    userId: userRef(),
    name: text("name").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("folders_user_idx").on(t.userId)],
);

export type MaterialData = {
  cornell?: { cues: string; notes: string; keywords: string; summary: string };
  lesson?: {
    objectives: string[];
    sections: { heading: string; body: string }[];
    examples: { problem: string; solution: string }[];
    commonMistakes: string[];
    uncertain?: string[];
  };
  conversationId?: string;
  /** An interactive lesson deck (ultimate-teacher format) and the level it was requested at. */
  deck?: { id: string; title: string; slides: { type: string; [k: string]: unknown }[] };
  deckLevel?: string;
  /** Which academy page the deck belongs to (none = English, as before). */
  deckSubject?: "physics";
  /** The test that goes with the deck (same topic, graded, no hints). */
  test?: { id: string; title: string; exam?: boolean; slides: { type: string; [k: string]: unknown }[] };
  /** The practice sheet that goes with the deck: exercises on their own, with hints and more than one try. */
  practice?: { id: string; title: string; practice?: boolean; slides: { type: string; [k: string]: unknown }[] };
  /** Raw lecture transcript the notes were made from (kept so the student can check the notes against it). */
  transcript?: string;
  /** A two-host audio review of the material: the script is spoken by the browser's voices. */
  podcast?: { title: string; chapters: { title: string; lines: { host: "A" | "B"; text: string }[] }[] };
};

export const materials = pgTable(
  "materials",
  {
    id: id(),
    userId: userRef(),
    folderId: uuid("folder_id").references(() => folders.id, { onDelete: "set null" }),
    subjectId: uuid("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    topicId: uuid("topic_id").references(() => topics.id, { onDelete: "set null" }),
    examId: uuid("exam_id").references(() => exams.id, { onDelete: "set null" }),
    /** lesson | summary | note | cornell | video | link | conversation | research | document */
    type: text("type").notNull(),
    title: text("title").notNull(),
    content: text("content").notNull().default(""),
    data: jsonb("data").$type<MaterialData>().notNull().default({}),
    sourceUrl: text("source_url"),
    /** user | ai | research */
    origin: text("origin").notNull().default("user"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("materials_user_idx").on(t.userId, t.createdAt)],
);

export const researchSources = pgTable(
  "research_sources",
  {
    id: id(),
    userId: userRef(),
    materialId: uuid("material_id")
      .notNull()
      .references(() => materials.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    title: text("title").notNull().default(""),
    /** web | video | user */
    kind: text("kind").notNull().default("web"),
    /** Passages cited from this source (returned by the search tool, not generated) */
    citedText: text("cited_text").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("sources_material_idx").on(t.materialId)],
);

// ───────────────────────── Flashcards ─────────────────────────
export const flashcards = pgTable(
  "flashcards",
  {
    id: id(),
    userId: userRef(),
    subjectId: uuid("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    topicId: uuid("topic_id").references(() => topics.id, { onDelete: "set null" }),
    materialId: uuid("material_id").references(() => materials.id, { onDelete: "set null" }),
    front: text("front").notNull(),
    back: text("back").notNull(),
    imageUrl: text("image_url"),
    difficulty: smallint("difficulty").notNull().default(2),
    /** manual | ai | lesson | research */
    source: text("source").notNull().default("manual"),
    /** new | learning | review | relearning */
    state: text("state").notNull().default("new"),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull().defaultNow(),
    intervalDays: real("interval_days").notNull().default(0),
    ease: real("ease").notNull().default(2.5),
    reps: integer("reps").notNull().default(0),
    lapses: integer("lapses").notNull().default(0),
    lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("cards_user_due_idx").on(t.userId, t.dueAt)],
);

export const flashcardReviews = pgTable(
  "flashcard_reviews",
  {
    id: id(),
    userId: userRef(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => flashcards.id, { onDelete: "cascade" }),
    /** 1 again, 2 hard, 3 good, 4 easy */
    rating: smallint("rating").notNull(),
    intervalBefore: real("interval_before").notNull(),
    intervalAfter: real("interval_after").notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("reviews_user_idx").on(t.userId, t.reviewedAt)],
);

// ───────────────────────── Quizzes & exams ─────────────────────────
export const quizzes = pgTable(
  "quizzes",
  {
    id: id(),
    userId: userRef(),
    title: text("title").notNull(),
    /** practice | exam */
    mode: text("mode").notNull().default("practice"),
    /** general | sat | trick */
    track: text("track").notNull().default("general"),
    subjectId: uuid("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    topicIds: jsonb("topic_ids").$type<string[]>().notNull().default([]),
    difficulty: text("difficulty").notNull().default("medium"),
    timeLimitSec: integer("time_limit_sec"),
    /** ai | manual | bank | followup */
    source: text("source").notNull().default("manual"),
    parentAttemptId: uuid("parent_attempt_id"),
    createdAt: createdAt(),
  },
  (t) => [index("quizzes_user_idx").on(t.userId)],
);

export const quizQuestions = pgTable(
  "quiz_questions",
  {
    id: id(),
    userId: userRef(),
    quizId: uuid("quiz_id")
      .notNull()
      .references(() => quizzes.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    /** mcq | tf | numeric | open */
    type: text("type").notNull(),
    prompt: text("prompt").notNull(),
    options: jsonb("options").$type<string[]>().notNull().default([]),
    /** mcq: option index as string; tf: "true"/"false"; numeric: number; open: model answer */
    answer: text("answer").notNull(),
    explanation: text("explanation").notNull().default(""),
    topicId: uuid("topic_id").references(() => topics.id, { onDelete: "set null" }),
    /** label used when no topic row exists (SAT domain, trick id …) */
    topicLabel: text("topic_label").notNull().default(""),
    difficulty: text("difficulty").notNull().default("medium"),
    /** recall | understand | apply | transfer */
    cognitiveLevel: text("cognitive_level").notNull().default("understand"),
    /** A "similar question" the student asked for belongs to that attempt only, not to the quiz. */
    attemptId: uuid("attempt_id"),
  },
  (t) => [index("qq_quiz_idx").on(t.quizId)],
);

export type AttemptReport = {
  byTopic: { label: string; topicId: string | null; correct: number; total: number }[];
  mistakes: Record<string, number>;
  strong: string[];
  weak: string[];
  plan: string[];
  aiSummary?: string;
};

export const quizAttempts = pgTable(
  "quiz_attempts",
  {
    id: id(),
    userId: userRef(),
    quizId: uuid("quiz_id")
      .notNull()
      .references(() => quizzes.id, { onDelete: "cascade" }),
    mode: text("mode").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    score: real("score"),
    correct: integer("correct").notNull().default(0),
    incorrect: integer("incorrect").notNull().default(0),
    unanswered: integer("unanswered").notNull().default(0),
    durationSec: integer("duration_sec").notNull().default(0),
    report: jsonb("report").$type<AttemptReport>(),
  },
  (t) => [index("attempts_user_idx").on(t.userId, t.startedAt)],
);

export const attemptAnswers = pgTable(
  "attempt_answers",
  {
    id: id(),
    userId: userRef(),
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => quizAttempts.id, { onDelete: "cascade" }),
    questionId: uuid("question_id")
      .notNull()
      .references(() => quizQuestions.id, { onDelete: "cascade" }),
    response: text("response"),
    isCorrect: boolean("is_correct"),
    /** 0..1 partial credit for open questions */
    score: real("score"),
    timeSpentSec: integer("time_spent_sec").notNull().default(0),
    flagged: boolean("flagged").notNull().default(false),
    feedback: text("feedback").notNull().default(""),
    /** knowledge | misunderstanding | calculation | careless | method | time | misread */
    mistakeType: text("mistake_type"),
    /** user | ai | rule */
    mistakeSource: text("mistake_source"),
  },
  (t) => [uniqueIndex("answers_attempt_q").on(t.attemptId, t.questionId)],
);

// ───────────────────────── AI conversations ─────────────────────────
export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    userId: userRef(),
    title: text("title").notNull().default(""),
    /** tutor | coach | feynman */
    kind: text("kind").notNull().default("tutor"),
    mode: text("mode").notNull().default("guided"),
    subjectId: uuid("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    topicId: uuid("topic_id").references(() => topics.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("conv_user_idx").on(t.userId, t.updatedAt)],
);

export type Attachment = { name: string; mediaType: string; size: number; data?: string };

export const messages = pgTable(
  "messages",
  {
    id: id(),
    userId: userRef(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    content: text("content").notNull(),
    attachments: jsonb("attachments").$type<Attachment[]>().notNull().default([]),
    createdAt: createdAt(),
  },
  (t) => [index("messages_conv_idx").on(t.conversationId, t.createdAt)],
);

export const aiUsage = pgTable(
  "ai_usage",
  {
    id: id(),
    userId: userRef(),
    feature: text("feature").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("ai_usage_user_idx").on(t.userId, t.createdAt)],
);

// ───────────────────────── Learning methods ─────────────────────────
export const methodSessions = pgTable(
  "method_sessions",
  {
    id: id(),
    userId: userRef(),
    /** blurting | feynman | cornell | active_recall */
    method: text("method").notNull(),
    topicId: uuid("topic_id").references(() => topics.id, { onDelete: "set null" }),
    input: text("input").notNull().default(""),
    result: jsonb("result").$type<Record<string, unknown>>().notNull().default({}),
    /** 0..100 coverage / quality */
    score: real("score"),
    createdAt: createdAt(),
  },
  (t) => [index("method_user_idx").on(t.userId)],
);

// ───────────────────────── Gamification ─────────────────────────
export const xpTransactions = pgTable(
  "xp_transactions",
  {
    id: id(),
    userId: userRef(),
    amount: integer("amount").notNull(),
    reason: text("reason").notNull(),
    /** Idempotency key: XP is granted at most once per (reason, ref) */
    refKey: text("ref_key").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("xp_user_ref").on(t.userId, t.reason, t.refKey), index("xp_user_idx").on(t.userId, t.createdAt)],
);

export const userAchievements = pgTable(
  "user_achievements",
  {
    userId: userRef(),
    key: text("key").notNull(),
    unlockedAt: timestamp("unlocked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: userRef(),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    href: text("href"),
    dedupeKey: text("dedupe_key").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("notif_dedupe").on(t.userId, t.dedupeKey), index("notif_user_idx").on(t.userId, t.createdAt)],
);

// ───────────────────────── Specialized academies ─────────────────────────
export const trickProgress = pgTable(
  "trick_progress",
  {
    userId: userRef(),
    trickId: text("trick_id").notNull(),
    learnedAt: timestamp("learned_at", { withTimezone: true }),
    bestScore: real("best_score"),
    lastPracticedAt: timestamp("last_practiced_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.trickId] })],
);

export const scrollBreaks = pgTable(
  "scroll_breaks",
  {
    id: id(),
    userId: userRef(),
    activity: text("activity").notNull(),
    completed: boolean("completed").notNull().default(false),
    correct: boolean("correct"),
    createdAt: createdAt(),
  },
  (t) => [index("breaks_user_idx").on(t.userId, t.createdAt)],
);

export const scrollLogs = pgTable(
  "scroll_logs",
  {
    id: id(),
    userId: userRef(),
    date: date("date").notNull(),
    minutes: integer("minutes").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("scroll_logs_user_date").on(t.userId, t.date)],
);

// ───────────────────────── Smart Study System ─────────────────────────
/** One practice answer in a Smart Study trainer (real result only — never generated). */
export const studyAttempts = pgTable(
  "study_attempts",
  {
    id: id(),
    userId: userRef(),
    /** english | math | physics | science | arabic | hebrew */
    subject: text("subject").notNull(),
    /** method key, e.g. active_recall, feynman, interleaving */
    method: text("method").notNull(),
    /** topic label inside the subject, e.g. "שברים", "Present Perfect" */
    topic: text("topic").notNull(),
    itemKey: text("item_key").notNull(),
    correct: boolean("correct").notNull(),
    /** 0..1 */
    score: real("score").notNull(),
    hintsUsed: integer("hints_used").notNull().default(0),
    /** what went wrong, for the mistakes history (the question, the answer given and the right one) */
    mistake: jsonb("mistake").$type<{ q: string; given: string; right: string; why?: string; type?: string } | null>(),
    createdAt: createdAt(),
  },
  (t) => [index("study_attempts_user_idx").on(t.userId, t.createdAt), index("study_attempts_subject_idx").on(t.userId, t.subject)],
);

/** Spaced-repetition schedule of each practised item (topic, word or exercise family). */
export const studyReviews = pgTable(
  "study_reviews",
  {
    userId: userRef(),
    itemKey: text("item_key").notNull(),
    subject: text("subject").notNull(),
    method: text("method").notNull(),
    topic: text("topic").notNull(),
    label: text("label").notNull(),
    state: text("state").notNull().default("new"),
    intervalDays: real("interval_days").notNull().default(0),
    ease: real("ease").notNull().default(2.5),
    reps: integer("reps").notNull().default(0),
    lapses: integer("lapses").notNull().default(0),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull().defaultNow(),
    lastScore: real("last_score"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.itemKey] }), index("study_reviews_due_idx").on(t.userId, t.dueAt)],
);

/** A concept map the student built. */
export const conceptMaps = pgTable(
  "concept_maps",
  {
    id: id(),
    userId: userRef(),
    subject: text("subject").notNull(),
    title: text("title").notNull(),
    nodes: jsonb("nodes").$type<{ id: string; label: string; x: number; y: number }[]>().notNull().default([]),
    edges: jsonb("edges").$type<{ from: string; to: string; label: string }[]>().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("concept_maps_user_idx").on(t.userId)],
);

// ───────────────────────── AI provider router ─────────────────────────
/**
 * One row per provider call (success or failure). Stores no prompt or response
 * content and no user id — only routing metadata, for monitoring and quotas.
 */
export const aiProviderEvents = pgTable(
  "ai_provider_events",
  {
    id: id(),
    op: text("op").notNull(),
    provider: text("provider").notNull(),
    /** Non-reversible key fingerprint, e.g. "gemini#1:a3f9c1" — never the key itself. */
    keyId: text("key_id").notNull(),
    model: text("model").notNull(),
    tier: text("tier").notNull(),
    ok: boolean("ok").notNull(),
    kind: text("kind"),
    status: integer("status"),
    latencyMs: integer("latency_ms").notNull(),
    attempt: integer("attempt").notNull(),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    message: text("message"),
    createdAt: createdAt(),
  },
  (t) => [index("ai_events_time_idx").on(t.createdAt), index("ai_events_key_idx").on(t.keyId, t.createdAt)],
);

/** Admin-editable routing settings (single row, id = 1). Env vars provide the defaults. */
export const aiRouterSettings = pgTable("ai_router_settings", {
  id: integer("id").primaryKey(),
  order: jsonb("order").$type<string[]>().notNull().default([]),
  disabled: jsonb("disabled").$type<string[]>().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * API keys that users add themselves in Settings. Encrypted at rest (AES-256-GCM);
 * the plaintext key is never sent back to the browser — only its last 4 characters.
 */
export const userAiKeys = pgTable(
  "user_ai_keys",
  {
    id: id(),
    userId: userRef(),
    provider: text("provider").notNull(),
    ciphertext: text("ciphertext").notNull(),
    iv: text("iv").notNull(),
    tag: text("tag").notNull(),
    last4: text("last4").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("user_ai_keys_user_provider").on(t.userId, t.provider)],
);
