"use server";
import { z } from "zod";
import { and, eq, inArray, max, notExists } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { attemptAnswers, quizAttempts, quizQuestions, quizzes, subjects, topicMastery, topics } from "@/db/schema";
import { authedAction, optionalUuid, uuid, UserFacingError } from "../action";
import { assertSubject, assertTopic, ownedTopicIds } from "../ownership";
import { getCurrentUser } from "../auth";
import { aiConfigured } from "../ai";
import { generateQuestions } from "../services/generate";
import {
  applyAnswerEffects,
  createQuizWithAttempt,
  gradeOnce,
  gradeResponse,
  loadAttempt,
  questionsFromCards,
  rulePlan,
  submitAttempt,
  summarize,
  topicNamesOf,
  upsertAnswer,
  type FullReport,
  type NewQuestion,
} from "../services/quiz";
import { parseNumber } from "@/lib/domain/grading";
import { uploadSchema, uploadsToParts } from "../uploads";

const qType = z.enum(["mcq", "tf", "numeric", "open"]);
const difficulty = z.enum(["easy", "medium", "hard", "exam", "mixed"]);

export type PublicQuestion = { id: string; type: string; prompt: string; options: string[]; topicLabel: string; difficulty: string; position: number };

async function attemptFor(userId: string, attemptId: string) {
  const data = await loadAttempt(userId, attemptId);
  if (!data) throw new UserFacingError("הניסיון לא נמצא");
  return data;
}

export const createPractice = authedAction(
  z.object({
    mode: z.enum(["practice", "exam"]),
    subjectId: optionalUuid,
    topicIds: z.array(uuid).max(30).default([]),
    difficulty: difficulty.default("medium"),
    count: z.number().int().min(1).max(40).default(8),
    types: z.array(qType).min(1).default(["mcq", "numeric", "open"]),
    timeLimitMin: z.number().int().min(1).max(300).nullish(),
    source: z.enum(["ai", "cards"]).default("ai"),
    adaptive: z.boolean().default(false),
    text: z.string().max(60000).optional(),
    files: z.array(uploadSchema).max(3).default([]),
    title: z.string().max(200).optional(),
  }),
  async (input, userId) => {
    const subject = await assertSubject(userId, input.subjectId);
    let topicIds = await ownedTopicIds(userId, input.topicIds);
    const explicitTopics = topicIds.length > 0;
    // If a subject is chosen without topics, use all its topics.
    if (!topicIds.length && subject) {
      topicIds = (await db.select({ id: topics.id }).from(topics).where(and(eq(topics.userId, userId), eq(topics.subjectId, subject.id)))).map((t) => t.id);
    }
    const topicRows = topicIds.length ? await db.select().from(topics).where(inArray(topics.id, topicIds)) : [];
    // Topics of several subjects: the practice belongs to none of them.
    const subjectIds = [...new Set(topicRows.map((t) => t.subjectId))];
    const subj = explicitTopics ? (subjectIds.length === 1 ? await assertSubject(userId, subjectIds[0]) : null) : subject;
    const adaptive = input.adaptive && input.mode === "practice";

    let questions: NewQuestion[] = [];
    let source: "ai" | "cards" = input.source;
    if (input.source === "cards") {
      questions = await questionsFromCards(userId, explicitTopics ? topicIds : [], subj?.id ?? null, input.count);
      if (!questions.length) throw new UserFacingError("אין כרטיסיות בנושאים שנבחרו. צרו כרטיסיות או בחרו יצירה עם AI.");
    } else {
      if (!(await aiConfigured())) throw new UserFacingError("יצירת שאלות עם AI אינה זמינה (הוסיפו מפתח AI בהגדרות). אפשר לתרגל מתוך הכרטיסיות שלך או לבנות בוחן ידני.");
      const mastery = topicIds.length ? await db.select().from(topicMastery).where(inArray(topicMastery.topicId, topicIds)) : [];
      const mMap = new Map(mastery.map((m) => [m.topicId, m]));
      const parts = uploadsToParts(input.files);
      const gen = await generateQuestions(userId, {
        subject: subj?.name,
        topics: topicRows.map((t) => {
          const m = mMap.get(t.id);
          return { name: t.name, understanding: m?.understanding, level: m?.level, mistakes: Object.keys(m?.mistakes ?? {}) };
        }),
        // Adaptive practice draws from a larger mixed-difficulty pool.
        count: adaptive ? Math.min(40, Math.ceil(input.count * 1.8)) : input.count,
        difficulty: adaptive ? "mixed" : input.difficulty,
        types: input.types,
        purpose: input.mode === "exam" ? "סימולציית מבחן אמיתית — כיסוי מאוזן של הנושאים." : undefined,
        source: input.text?.trim() || parts.length ? { text: input.text, parts } : undefined,
      });
      questions = gen.map((q) => ({ ...q, topicId: topicRows[q.topicIndex]?.id ?? topicRows[0]?.id ?? null }));
      source = "ai";
    }
    if (!questions.length) throw new UserFacingError("לא הצלחתי ליצור שאלות. נסו שוב או שנו את ההגדרות.");
    const names = topicRows.map((t) => t.name);
    const title =
      input.title ||
      `${input.mode === "exam" ? "סימולציית מבחן" : adaptive ? "תרגול אדפטיבי" : "תרגול"}${names.length === 1 ? `: ${names[0]}` : subj ? `: ${subj.name}` : ""}`;
    const attemptId = await createQuizWithAttempt(
      userId,
      {
        title,
        mode: input.mode,
        subjectId: subj?.id ?? null,
        topicIds,
        difficulty: input.difficulty,
        timeLimitSec: input.mode === "exam" && input.timeLimitMin ? input.timeLimitMin * 60 : null,
        source,
        adaptive,
      },
      questions,
    );
    revalidatePath("/practice");
    return { attemptId, adaptiveCount: adaptive ? input.count : null };
  },
);

const manualQuestion = z
  .object({
    type: qType,
    prompt: z.string().trim().min(1, "חסר נוסח שאלה").max(4000),
    options: z.array(z.string().trim().max(1000)).max(6).default([]),
    answer: z.string().trim().min(1, "חסרה תשובה").max(4000),
    explanation: z.string().max(4000).default(""),
  })
  .refine((q) => q.type !== "mcq" || (q.options.filter(Boolean).length >= 2 && !!q.options[Number(q.answer)]), { message: "בשאלה אמריקאית צריך לפחות 2 אפשרויות, והתשובה שסומנה כנכונה לא יכולה להיות ריקה" })
  .refine((q) => q.type !== "tf" || q.answer === "true" || q.answer === "false", { message: "בשאלת נכון/לא נכון צריך לסמן מה התשובה" })
  .refine((q) => q.type !== "numeric" || parseNumber(q.answer) !== null, { message: "בשאלה מספרית התשובה צריכה להיות מספר" });

/** Empty options are dropped, and the right answer keeps pointing at the same one. */
function withoutBlanks(q: { type: string; options: string[]; answer: string }) {
  if (q.type !== "mcq") return { options: [] };
  return { options: q.options.filter(Boolean), answer: String(q.options.slice(0, Number(q.answer)).filter(Boolean).length) };
}

export const createManualQuiz = authedAction(
  z.object({ title: z.string().trim().min(1, "חסרה כותרת").max(200), mode: z.enum(["practice", "exam"]), subjectId: optionalUuid, topicId: optionalUuid, timeLimitMin: z.number().int().min(1).max(300).nullish(), questions: z.array(manualQuestion).min(1).max(60) }),
  async (input, userId) => {
    const topic = await assertTopic(userId, input.topicId);
    const subjectId = topic?.subjectId ?? input.subjectId ?? null;
    await assertSubject(userId, subjectId);
    const attemptId = await createQuizWithAttempt(
      userId,
      { title: input.title, mode: input.mode, subjectId, topicIds: topic ? [topic.id] : [], difficulty: "medium", timeLimitSec: input.mode === "exam" && input.timeLimitMin ? input.timeLimitMin * 60 : null, source: "manual" },
      input.questions.map((q) => ({ ...q, ...withoutBlanks(q), topicId: topic?.id ?? null, difficulty: "medium", cognitiveLevel: "understand" as const })),
    );
    revalidatePath("/practice");
    return { attemptId };
  },
);

/** Restart an existing quiz with a fresh attempt. */
export const retakeQuiz = authedAction(z.object({ quizId: uuid }), async ({ quizId }, userId) => {
  const [q] = await db.select().from(quizzes).where(and(eq(quizzes.id, quizId), eq(quizzes.userId, userId)));
  if (!q) throw new UserFacingError("הבוחן לא נמצא");
  const [a] = await db.insert(quizAttempts).values({ userId, quizId, mode: q.mode }).returning();
  revalidatePath("/practice");
  return { attemptId: a.id };
});

export const serveQuestion = authedAction(z.object({ attemptId: uuid, questionId: uuid }), async ({ attemptId, questionId }, userId) => {
  const { attempt, questions } = await attemptFor(userId, attemptId);
  if (attempt.submittedAt) throw new UserFacingError("הבוחן כבר הוגש");
  if (!questions.some((q) => q.id === questionId)) throw new UserFacingError("השאלה לא נמצאה");
  await db.insert(attemptAnswers).values({ userId, attemptId, questionId }).onConflictDoNothing();
});

export const saveAnswer = authedAction(
  z.object({ attemptId: uuid, questionId: uuid, response: z.string().max(8000).nullable(), timeSpentSec: z.number().int().min(0).max(36000), flagged: z.boolean().default(false) }),
  async ({ attemptId, questionId, response, timeSpentSec, flagged }, userId) => {
    const { attempt, questions } = await attemptFor(userId, attemptId);
    if (attempt.submittedAt) throw new UserFacingError("הבוחן כבר הוגש");
    if (!questions.some((q) => q.id === questionId)) throw new UserFacingError("השאלה לא נמצאה");
    await upsertAnswer(userId, attemptId, questionId, { response, timeSpentSec, flagged });
  },
);

export const checkAnswer = authedAction(
  z.object({ attemptId: uuid, questionId: uuid, response: z.string().max(8000), timeSpentSec: z.number().int().min(0).max(36000) }),
  async ({ attemptId, questionId, response, timeSpentSec }, userId) => {
    const { attempt, questions, answers } = await attemptFor(userId, attemptId);
    if (attempt.mode !== "practice") throw new UserFacingError("במצב מבחן התשובות נבדקות רק בסוף");
    if (attempt.submittedAt) throw new UserFacingError("הבוחן כבר הוגש");
    const q = questions.find((x) => x.id === questionId);
    if (!q) throw new UserFacingError("השאלה לא נמצאה");
    const prev = answers.find((a) => a.questionId === questionId);
    if (prev && (prev.isCorrect !== null || prev.score !== null)) throw new UserFacingError("כבר ענית על השאלה הזו");
    const g = await gradeResponse(userId, q, response, timeSpentSec);
    if (!(await gradeOnce(userId, attemptId, questionId, { response, timeSpentSec, isCorrect: g.isCorrect, score: g.score, feedback: g.feedback, mistakeType: g.mistakeType, mistakeSource: g.mistakeSource }))) throw new UserFacingError("כבר ענית על השאלה הזו");
    if (g.score !== null) await applyAnswerEffects(userId, attemptId, q, g.score, g.mistakeType);
    return {
      isCorrect: g.isCorrect,
      score: g.score,
      needsSelfGrade: g.needsSelfGrade,
      feedback: g.feedback,
      explanation: q.explanation,
      correctAnswer: q.answer,
      mistakeType: g.mistakeType,
    };
  },
);

export const selfGrade = authedAction(z.object({ attemptId: uuid, questionId: uuid, score: z.union([z.literal(0), z.literal(0.5), z.literal(1)]) }), async ({ attemptId, questionId, score }, userId) => {
  const { attempt, questions, answers } = await attemptFor(userId, attemptId);
  const q = questions.find((x) => x.id === questionId);
  const a = answers.find((x) => x.questionId === questionId);
  if (!q || !a) throw new UserFacingError("התשובה לא נמצאה");
  if (a.score !== null) throw new UserFacingError("השאלה כבר דורגה");
  if (!(await gradeOnce(userId, attemptId, questionId, { score, isCorrect: score >= 0.6, mistakeType: score >= 0.6 ? null : "knowledge", mistakeSource: score >= 0.6 ? null : "user" }))) throw new UserFacingError("השאלה כבר דורגה");
  await applyAnswerEffects(userId, attemptId, q, score, score >= 0.6 ? null : "knowledge");
  if (attempt.submittedAt) await recomputeReport(userId, attemptId);
});

export const similarQuestion = authedAction(z.object({ attemptId: uuid, questionId: uuid }), async ({ attemptId, questionId }, userId) => {
  const { attempt, quiz, questions } = await attemptFor(userId, attemptId);
  if (attempt.submittedAt) throw new UserFacingError("הבוחן כבר הוגש");
  const q = questions.find((x) => x.id === questionId);
  if (!q) throw new UserFacingError("השאלה לא נמצאה");
  const topic = q.topicId ? await assertTopic(userId, q.topicId) : null;
  const [s] = quiz.subjectId ? await db.select().from(subjects).where(eq(subjects.id, quiz.subjectId)) : [];
  const gen = await generateQuestions(userId, {
    subject: s?.name,
    topics: [{ name: topic?.name ?? q.topicLabel ?? "כללי" }],
    count: 1,
    difficulty: q.difficulty === "exam" || q.difficulty === "hard" ? "medium" : "easy",
    types: [q.type as "mcq"],
    purpose: `שאלה דומה לשאלה שהתלמיד טעה בה, אבל עם מספרים/הקשר אחרים, כדי לתרגל שוב את אותו עיקרון. השאלה המקורית: ${q.prompt}`,
  });
  if (!gen[0]) throw new UserFacingError("לא הצלחתי ליצור שאלה דומה. נסו שוב.");
  const [{ m }] = await db.select({ m: max(quizQuestions.position) }).from(quizQuestions).where(eq(quizQuestions.quizId, quiz.id));
  const [row] = await db
    .insert(quizQuestions)
    .values({ userId, quizId: quiz.id, attemptId, position: (m ?? 0) + 1, type: gen[0].type, prompt: gen[0].prompt, options: gen[0].options, answer: gen[0].answer, explanation: gen[0].explanation, topicId: q.topicId, topicLabel: q.topicLabel, difficulty: gen[0].difficulty, cognitiveLevel: gen[0].cognitiveLevel })
    .returning();
  await db.insert(attemptAnswers).values({ userId, attemptId, questionId: row.id }).onConflictDoNothing();
  return { id: row.id, type: row.type, prompt: row.prompt, options: row.options, topicLabel: row.topicLabel, difficulty: row.difficulty, position: row.position } satisfies PublicQuestion;
});

export const submitQuiz = authedAction(z.object({ attemptId: uuid }), async ({ attemptId }, userId) => {
  const user = await getCurrentUser();
  await submitAttempt(userId, attemptId, user?.prefs.timezone ?? "Asia/Jerusalem");
  // No revalidatePath here: it would re-render the (now redirecting) attempt page inside
  // the action response and race the client's navigation to the report. All routes are dynamic.
  return { attemptId };
});

const mistakeEnum = z.enum(["knowledge", "misunderstanding", "calculation", "careless", "method", "time", "misread"]);

/** Student overrides the mistake classification for a question. */
export const setMistakeType = authedAction(z.object({ attemptId: uuid, questionId: uuid, mistakeType: mistakeEnum }), async ({ attemptId, questionId, mistakeType }, userId) => {
  await db
    .update(attemptAnswers)
    .set({ mistakeType, mistakeSource: "user" })
    .where(and(eq(attemptAnswers.attemptId, attemptId), eq(attemptAnswers.questionId, questionId), eq(attemptAnswers.userId, userId)));
  await recomputeReport(userId, attemptId);
  revalidatePath(`/practice/report/${attemptId}`);
});

async function recomputeReport(userId: string, attemptId: string) {
  const data = await loadAttempt(userId, attemptId);
  if (!data?.attempt.report) return;
  const served = data.quiz.difficulty === "adaptive" ? data.questions.filter((q) => data.answers.some((a) => a.questionId === q.id)) : data.questions;
  const { correct, incorrect, unanswered, score, byTopic, strong, weak, mistakes } = summarize(served, new Map(data.answers.map((a) => [a.questionId, a])), await topicNamesOf(userId));
  const report: FullReport = { ...(data.attempt.report as FullReport), mistakes, byTopic, strong, weak };
  // The AI's plan stays; the one made by rules follows the new grades.
  if (!report.aiSummary) report.plan = rulePlan(byTopic, mistakes, weak);
  await db.update(quizAttempts).set({ report, correct, incorrect, unanswered, score }).where(eq(quizAttempts.id, attemptId));
}

/** Follow-up test focused on what went wrong: similar questions from the analysis + new questions on weak topics. */
export const createFollowUp = authedAction(z.object({ attemptId: uuid }), async ({ attemptId }, userId) => {
  const data = await attemptFor(userId, attemptId);
  if (!data.attempt.submittedAt) throw new UserFacingError("יש להגיש את הבוחן קודם");
  const report = data.attempt.report as FullReport | null;
  const missed = data.questions.filter((q) => {
    const a = data.answers.find((x) => x.questionId === q.id);
    // Adaptive practice: a question that was never shown isn't a mistake.
    if (!a && data.quiz.difficulty === "adaptive") return false;
    // An open answer that still waits for its grade isn't a mistake either.
    return !a?.response || (a.score !== null && a.score < 0.6);
  });
  const weakIds = [...new Set(missed.flatMap((q) => (q.topicId ? [q.topicId] : [])))];
  const questions: NewQuestion[] = [];
  for (const it of report?.items ?? []) {
    const src = data.questions.find((q) => q.id === it.questionId);
    if (it.similarQuestion && it.similarAnswer)
      questions.push({ type: "open", prompt: it.similarQuestion, options: [], answer: it.similarAnswer, explanation: it.howToAvoid, topicId: src?.topicId ?? null, topicLabel: src?.topicLabel, difficulty: src?.difficulty ?? "medium", cognitiveLevel: "apply" });
  }
  // Quizzes without the student's own topics (SAT, tricks) keep the names of their areas.
  const labels = [...new Set(missed.map((q) => q.topicLabel || data.quiz.title))].slice(0, 8);
  const topicRows = weakIds.length ? await db.select().from(topics).where(inArray(topics.id, weakIds)) : [];
  if ((await aiConfigured()) && missed.length) {
    try {
      const gen = await generateQuestions(userId, {
        topics: topicRows.length ? topicRows.map((t) => ({ name: t.name })) : labels.map((name) => ({ name })),
        count: Math.max(3, 8 - questions.length),
        difficulty: "mixed",
        types: ["mcq", "numeric", "open"],
        purpose: `מבחן המשך לבדיקה שהתלמיד תיקן את הטעויות. התמקד בעקרונות שבהם טעה.${data.quiz.track === "sat" ? " אלה שאלות SAT: שאלות חדשות באותו סגנון ובאותה שפה כמו המקור." : ""}\nהשאלות שבהן טעה:\n${missed.slice(0, 8).map((q) => `- ${q.prompt.slice(0, 300)}`).join("\n")}`,
      });
      questions.push(...gen.map((q) => ({ ...q, topicId: topicRows[q.topicIndex]?.id ?? topicRows[0]?.id ?? null, topicLabel: topicRows.length ? undefined : (labels[q.topicIndex] ?? labels[0]) })));
    } catch {
      /* keep the similar questions we already have */
    }
  }
  if (questions.length < 3 && weakIds.length) questions.push(...(await questionsFromCards(userId, weakIds, null, 8 - questions.length)));
  if (!questions.length) {
    // Nothing went wrong or no material: retake the same questions.
    const [a] = await db.insert(quizAttempts).values({ userId, quizId: data.quiz.id, mode: "practice" }).returning();
    return { attemptId: a.id };
  }
  const id = await createQuizWithAttempt(
    userId,
    { title: `מבחן המשך: ${data.quiz.title}`, mode: "practice", track: data.quiz.track as "general", subjectId: data.quiz.subjectId, topicIds: weakIds, difficulty: "mixed", timeLimitSec: null, source: "followup", parentAttemptId: attemptId },
    questions,
  );
  return { attemptId: id };
});

export const deleteAttempt = authedAction(z.object({ attemptId: uuid }), async ({ attemptId }, userId) => {
  const [gone] = await db.delete(quizAttempts).where(and(eq(quizAttempts.id, attemptId), eq(quizAttempts.userId, userId))).returning({ quizId: quizAttempts.quizId });
  // The last attempt takes the quiz and its questions with it.
  if (gone) await db.delete(quizzes).where(and(eq(quizzes.id, gone.quizId), eq(quizzes.userId, userId), notExists(db.select({ id: quizAttempts.id }).from(quizAttempts).where(eq(quizAttempts.quizId, gone.quizId)))));
  revalidatePath("/practice");
});
