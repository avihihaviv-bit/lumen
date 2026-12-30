import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { attemptAnswers, flashcards, quizAttempts, quizQuestions, quizzes, topics, type AttemptReport } from "@/db/schema";
import { autoGrade, guessMistake } from "@/lib/domain/grading";
import { XP_RULES } from "@/lib/domain/gamification";
import type { CognitiveLevel } from "@/lib/domain/mastery";
import { UserFacingError } from "../action";
import { aiConfigured } from "../ai";
import { analyzeMistakes, gradeOpenAnswer } from "./generate";
import { recordMasteryEvent } from "./mastery";
import { awardDailyGoal } from "./study";
import { evaluateAchievements, grantXp } from "./xp";

export type NewQuestion = {
  type: "mcq" | "tf" | "numeric" | "open";
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
  topicId: string | null;
  topicLabel?: string;
  difficulty: string;
  cognitiveLevel: CognitiveLevel;
};

export type QuizMeta = {
  title: string;
  mode: "practice" | "exam";
  track?: "general" | "sat" | "trick";
  subjectId: string | null;
  topicIds: string[];
  difficulty: string;
  timeLimitSec: number | null;
  source: "ai" | "manual" | "bank" | "followup" | "cards";
  parentAttemptId?: string | null;
  adaptive?: boolean;
};

/** Creates the quiz, its questions and a fresh attempt. Returns the attempt id. */
export async function createQuizWithAttempt(userId: string, meta: QuizMeta, questions: NewQuestion[]) {
  if (!questions.length) throw new UserFacingError("לא נמצאו שאלות ליצירת הבוחן.");
  return db.transaction(async (tx) => {
    const [quiz] = await tx
      .insert(quizzes)
      .values({
        userId,
        title: meta.title.slice(0, 200),
        mode: meta.mode,
        track: meta.track ?? "general",
        subjectId: meta.subjectId,
        topicIds: meta.topicIds,
        difficulty: meta.adaptive ? "adaptive" : meta.difficulty,
        timeLimitSec: meta.timeLimitSec,
        source: meta.source,
        parentAttemptId: meta.parentAttemptId ?? null,
      })
      .returning();
    await tx.insert(quizQuestions).values(
      questions.map((q, i) => ({
        userId,
        quizId: quiz.id,
        position: i,
        type: q.type,
        prompt: q.prompt,
        options: q.options,
        answer: q.answer,
        explanation: q.explanation,
        topicId: q.topicId,
        topicLabel: q.topicLabel ?? "",
        difficulty: q.difficulty,
        cognitiveLevel: q.cognitiveLevel,
      })),
    );
    const [attempt] = await tx.insert(quizAttempts).values({ userId, quizId: quiz.id, mode: meta.mode }).returning();
    return attempt.id;
  });
}

/** Builds recall questions from the student's own flashcards (works without AI). */
export async function questionsFromCards(userId: string, topicIds: string[], subjectId: string | null, count: number): Promise<NewQuestion[]> {
  const conds = [eq(flashcards.userId, userId)];
  if (topicIds.length) conds.push(inArray(flashcards.topicId, topicIds));
  else if (subjectId) conds.push(eq(flashcards.subjectId, subjectId));
  const cards = await db.select().from(flashcards).where(and(...conds)).limit(400);
  if (!cards.length) return [];
  // Prefer cards the student struggles with (lapses, low ease), then random.
  const pick = [...cards].sort((a, b) => b.lapses - a.lapses || a.ease - b.ease || Math.random() - 0.5).slice(0, count);
  return pick.map((c) => {
    // Two cards can have the same answer: each option appears once.
    const pool = [...new Map(cards.filter((x) => x.id !== c.id && x.back.trim() !== c.back.trim() && x.back.length < 200).map((x) => [x.back.trim(), x])).values()];
    if (pool.length >= 3 && c.back.length < 200) {
      const distractors = shuffle(pool).slice(0, 3).map((x) => x.back);
      const options = shuffle([c.back, ...distractors]);
      return {
        type: "mcq" as const,
        prompt: c.front,
        options,
        answer: String(options.indexOf(c.back)),
        explanation: `התשובה הנכונה: ${c.back}`,
        topicId: c.topicId,
        difficulty: "medium",
        cognitiveLevel: "recall" as const,
      };
    }
    return { type: "open" as const, prompt: c.front, options: [], answer: c.back, explanation: "", topicId: c.topicId, difficulty: "medium", cognitiveLevel: "recall" as const };
  });
}

function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

export async function loadAttempt(userId: string, attemptId: string) {
  const [row] = await db
    .select({ a: quizAttempts, q: quizzes })
    .from(quizAttempts)
    .innerJoin(quizzes, eq(quizzes.id, quizAttempts.quizId))
    .where(and(eq(quizAttempts.id, attemptId), eq(quizAttempts.userId, userId)));
  if (!row) return null;
  const qs = await db.select().from(quizQuestions).where(and(eq(quizQuestions.quizId, row.q.id), or(isNull(quizQuestions.attemptId), eq(quizQuestions.attemptId, attemptId)))).orderBy(asc(quizQuestions.position));
  const answers = await db.select().from(attemptAnswers).where(eq(attemptAnswers.attemptId, attemptId));
  return { attempt: row.a, quiz: row.q, questions: qs, answers };
}

type GradeOutcome = { isCorrect: boolean | null; score: number | null; feedback: string; mistakeType: string | null; mistakeSource: string | null; needsSelfGrade: boolean };

/** Grades one response. Open questions use AI when configured; otherwise they need self-grading. */
export async function gradeResponse(userId: string, q: typeof quizQuestions.$inferSelect, response: string | null, timeSpentSec: number, avgTime = 60): Promise<GradeOutcome> {
  if (response == null || response.trim() === "")
    return { isCorrect: false, score: 0, feedback: "", mistakeType: guessMistake(q, null, timeSpentSec, avgTime), mistakeSource: "rule", needsSelfGrade: false };
  const auto = autoGrade(q, response);
  if (auto !== null) {
    return {
      isCorrect: auto,
      score: auto ? 1 : 0,
      feedback: "",
      mistakeType: auto ? null : guessMistake(q, response, timeSpentSec, avgTime),
      mistakeSource: auto ? null : "rule",
      needsSelfGrade: false,
    };
  }
  if (!(await aiConfigured())) return { isCorrect: null, score: null, feedback: "", mistakeType: null, mistakeSource: null, needsSelfGrade: true };
  try {
    const g = await gradeOpenAnswer(userId, q, response);
    return {
      isCorrect: g.score >= 0.6,
      score: g.score,
      feedback: [g.feedback, g.misconception ? `תפיסה שגויה שזוהתה: ${g.misconception}` : ""].filter(Boolean).join("\n\n"),
      mistakeType: g.score >= 0.6 ? null : g.mistakeType,
      mistakeSource: g.score >= 0.6 ? null : "ai",
      needsSelfGrade: false,
    };
  } catch {
    // AI failed (rate limit, etc.) — fall back to honest self-grading.
    return { isCorrect: null, score: null, feedback: "", mistakeType: null, mistakeSource: null, needsSelfGrade: true };
  }
}

export async function upsertAnswer(userId: string, attemptId: string, questionId: string, values: Partial<typeof attemptAnswers.$inferInsert>) {
  await db
    .insert(attemptAnswers)
    .values({ userId, attemptId, questionId, ...values })
    .onConflictDoUpdate({ target: [attemptAnswers.attemptId, attemptAnswers.questionId], set: values });
}

/** Stores a grade only if the answer has none yet: a double click or two tabs must not count one answer twice. */
export async function gradeOnce(userId: string, attemptId: string, questionId: string, values: Partial<typeof attemptAnswers.$inferInsert>) {
  const rows = await db
    .insert(attemptAnswers)
    .values({ userId, attemptId, questionId, ...values })
    .onConflictDoUpdate({ target: [attemptAnswers.attemptId, attemptAnswers.questionId], set: values, setWhere: and(isNull(attemptAnswers.score), isNull(attemptAnswers.isCorrect)) })
    .returning({ id: attemptAnswers.questionId });
  return rows.length > 0;
}

/** Mastery + XP for a graded answer. Idempotent per attempt/question. */
export async function applyAnswerEffects(userId: string, attemptId: string, q: typeof quizQuestions.$inferSelect, score: number, mistakeType: string | null) {
  if (q.topicId) await recordMasteryEvent(userId, q.topicId, { score, level: q.cognitiveLevel as CognitiveLevel, mistakeType });
  if (score >= 0.6) await grantXp(userId, "correct_answer", `${attemptId}:${q.id}`, XP_RULES.correctAnswer);
}

export type ReportItem = { questionId: string; whatWentWrong: string; howToAvoid: string; similarQuestion: string; similarAnswer: string };
export type FullReport = AttemptReport & { items?: ReportItem[]; adaptive?: boolean; aiError?: string };

export async function topicNamesOf(userId: string) {
  return new Map((await db.select({ id: topics.id, name: topics.name }).from(topics).where(eq(topics.userId, userId))).map((t) => [t.id, t.name]));
}

/** The numbers of a report, from the graded answers. Also used again after the student grades or classifies an answer. */
export function summarize(
  scored: Pick<typeof quizQuestions.$inferSelect, "id" | "topicId" | "topicLabel">[],
  answers: Map<string, Pick<typeof attemptAnswers.$inferSelect, "response" | "score" | "mistakeType">>,
  topicNames: Map<string, string>,
) {
  let correct = 0,
    incorrect = 0,
    unanswered = 0,
    points = 0,
    gradedCount = 0;
  const topicMap = new Map<string, { label: string; topicId: string | null; correct: number; total: number; waiting: number }>();
  const mistakes: Record<string, number> = {};
  for (const q of scored) {
    const a = answers.get(q.id);
    const label = q.topicId ? (topicNames.get(q.topicId) ?? q.topicLabel ?? "כללי") : q.topicLabel || "כללי";
    const key = q.topicId ?? `l:${label}`;
    const t = topicMap.get(key) ?? { label, topicId: q.topicId, correct: 0, total: 0, waiting: 0 };
    t.total++;
    if (!a?.response) unanswered++;
    else if (a.score === null) t.waiting++;
    else if (a.score >= 0.6) correct++;
    else incorrect++;
    if (a?.score != null) {
      points += a.score;
      if (a.response) gradedCount++;
      if (a.score >= 0.6) t.correct++;
      else if (a.mistakeType) mistakes[a.mistakeType] = (mistakes[a.mistakeType] ?? 0) + 1;
    }
    topicMap.set(key, t);
  }
  const all = [...topicMap.values()];
  // A topic whose answers wait for the student's own grade isn't weak yet.
  const judged = all.map((t) => ({ ...t, n: t.total - t.waiting })).filter((t) => t.n > 0);
  return {
    correct,
    incorrect,
    unanswered,
    gradedCount,
    score: scored.length ? Math.round((points / scored.length) * 1000) / 10 : 0,
    byTopic: all.map(({ label, topicId, correct: c, total }) => ({ label, topicId, correct: c, total })),
    strong: judged.filter((t) => t.n >= 2 && t.correct / t.n >= 0.8).map((t) => t.label),
    weak: judged.filter((t) => t.correct / t.n < 0.6).map((t) => t.label),
    mistakes,
  };
}

/** Finalizes an attempt: grades what's left, computes the report, applies mastery/XP, runs AI analysis if available. */
export async function submitAttempt(userId: string, attemptId: string, tz: string) {
  const data = await loadAttempt(userId, attemptId);
  if (!data) throw new UserFacingError("הניסיון לא נמצא");
  const { attempt, quiz, questions } = data;
  if (attempt.submittedAt) return attempt;
  const adaptive = quiz.difficulty === "adaptive";
  const answers = new Map(data.answers.map((a) => [a.questionId, a]));
  // In adaptive mode only served questions count.
  const scored = adaptive ? questions.filter((q) => answers.has(q.id)) : questions;
  const avgTime = Math.max(10, data.answers.reduce((s, a) => s + a.timeSpentSec, 0) / Math.max(1, data.answers.length));

  for (const q of scored) {
    const a = answers.get(q.id);
    const alreadyGraded = a && (a.isCorrect !== null || a.score !== null);
    if (alreadyGraded) continue;
    const g = await gradeResponse(userId, q, a?.response ?? null, a?.timeSpentSec ?? 0, avgTime);
    const vals = { isCorrect: g.isCorrect, score: g.score, feedback: g.feedback, mistakeType: g.mistakeType, mistakeSource: g.mistakeSource, response: a?.response ?? null, timeSpentSec: a?.timeSpentSec ?? 0 };
    const first = await gradeOnce(userId, attemptId, q.id, vals);
    answers.set(q.id, { ...(a ?? ({} as typeof attemptAnswers.$inferSelect)), ...vals, questionId: q.id } as typeof attemptAnswers.$inferSelect);
    if (!first) continue;
    // Practice mode applied effects per answer already; exam mode applies them now.
    if (g.score !== null && (a?.response ?? "") !== "") await applyAnswerEffects(userId, attemptId, q, g.score, g.mistakeType);
    else if (g.score === 0 && q.topicId && quiz.mode === "exam") await recordMasteryEvent(userId, q.topicId, { score: 0, level: q.cognitiveLevel as CognitiveLevel, mistakeType: g.mistakeType });
  }

  const topicNames = await topicNamesOf(userId);
  const { correct, incorrect, unanswered, gradedCount, score, byTopic, strong, weak, mistakes } = summarize(scored, answers, topicNames);
  const plan = rulePlan(byTopic, mistakes, weak);
  // From start to finish; but when the student came back a day later, only the time spent on the questions.
  const elapsed = Math.round((Date.now() - attempt.startedAt.getTime()) / 1000);
  const spent = [...answers.values()].reduce((s, a) => s + (a.timeSpentSec ?? 0), 0);
  const durationSec = Math.max(1, quiz.mode === "exam" && quiz.timeLimitSec ? Math.min(elapsed, quiz.timeLimitSec) : elapsed > spent + 1800 && spent > 0 ? spent : elapsed);

  const report: FullReport = { byTopic, mistakes, strong, weak, plan, adaptive };

  // AI analysis of mistakes (classification, explanation, similar questions, plan)
  const wrong = scored
    .map((q, i) => ({ q, a: answers.get(q.id), i }))
    .filter(({ a }) => !a?.response || (a.score !== null && (a.score ?? 0) < 0.6));
  if (wrong.length && (await aiConfigured())) {
    try {
      const analysis = await analyzeMistakes(
        userId,
        wrong.slice(0, 15).map(({ q, a, i }) => ({
          index: i + 1,
          prompt: q.prompt + (q.type === "mcq" ? `\nאפשרויות: ${q.options.map((o, j) => `(${j + 1}) ${o}`).join(" ")}` : ""),
          correct: q.type === "mcq" ? q.options[Number(q.answer)] ?? q.answer : q.type === "tf" ? (q.answer === "true" ? "נכון" : "לא נכון") : q.answer,
          response: a?.response ? (q.type === "mcq" ? (q.options[Number(a.response)] ?? a.response) : q.type === "tf" ? (a.response === "true" ? "נכון" : "לא נכון") : a.response) : "",
          explanation: q.explanation,
          timeSpentSec: a?.timeSpentSec ?? 0,
          topic: q.topicId ? (topicNames.get(q.topicId) ?? "") : q.topicLabel,
        })),
        { score, avgTimeSec: avgTime, byTopic: byTopic.map((t) => `${t.label}: ${t.correct}/${t.total}`).join(", ") },
      );
      report.aiSummary = analysis.summary;
      if (analysis.plan.length) report.plan = analysis.plan.slice(0, 6);
      report.items = [];
      for (const it of analysis.items) {
        const w = wrong.find((x) => x.i + 1 === it.index);
        if (!w) continue;
        report.items.push({ questionId: w.q.id, whatWentWrong: it.whatWentWrong, howToAvoid: it.howToAvoid, similarQuestion: it.similarQuestion, similarAnswer: it.similarAnswer });
        await db
          .update(attemptAnswers)
          .set({ mistakeType: it.mistakeType, mistakeSource: "ai" })
          .where(and(eq(attemptAnswers.attemptId, attemptId), eq(attemptAnswers.questionId, w.q.id), or(isNull(attemptAnswers.mistakeSource), ne(attemptAnswers.mistakeSource, "user"))));
        if (w.a) answers.set(w.q.id, { ...w.a, mistakeType: it.mistakeType });
      }
      // Counted again over all the mistakes, also those the AI didn't get to.
      report.mistakes = summarize(scored, answers, topicNames).mistakes;
    } catch (e) {
      report.aiError = e instanceof Error ? e.message : "analysis failed";
    }
  }

  const [updated] = await db
    .update(quizAttempts)
    .set({ submittedAt: new Date(), score, correct, incorrect, unanswered, durationSec, report })
    .where(eq(quizAttempts.id, attemptId))
    .returning();

  // XP: completion + improvement over the previous attempt in the same track/subject
  if (gradedCount > 0) await grantXp(userId, "quiz_completed", attemptId, XP_RULES.quizCompleted);
  const prev = await db
    .select({ score: quizAttempts.score })
    .from(quizAttempts)
    .innerJoin(quizzes, eq(quizzes.id, quizAttempts.quizId))
    .where(
      and(
        eq(quizAttempts.userId, userId),
        isNotNull(quizAttempts.submittedAt),
        ne(quizAttempts.id, attemptId),
        eq(quizzes.track, quiz.track),
        quiz.subjectId ? eq(quizzes.subjectId, quiz.subjectId) : isNull(quizzes.subjectId),
      ),
    )
    .orderBy(desc(quizAttempts.submittedAt))
    .limit(1);
  if (prev[0]?.score != null && score - prev[0].score >= 10) await grantXp(userId, "score_improved", attemptId, XP_RULES.scoreImproved);
  await awardDailyGoal(userId);
  await evaluateAchievements(userId, tz);
  return updated;
}

/** `weakLabels`: a topic whose answers still wait for the student's own grade isn't among them. */
export function rulePlan(byTopic: { label: string; correct: number; total: number }[], mistakes: Record<string, number>, weakLabels: string[]): string[] {
  const plan: string[] = [];
  const weak = [...byTopic].filter((t) => weakLabels.includes(t.label)).sort((a, b) => a.correct / a.total - b.correct / b.total);
  for (const t of weak.slice(0, 3)) plan.push(`לחזור על "${t.label}" (${t.correct}/${t.total}) — קודם הסבר ודוגמה, אחר כך 5 תרגילים ברמה עולה.`);
  const top = Object.entries(mistakes).sort((a, b) => b[1] - a[1])[0];
  if (top) {
    const tips: Record<string, string> = {
      calculation: "לבדוק כל שלב חישוב ולהעריך את סדר הגודל של התוצאה.",
      careless: "להאט: לסמן מה נשאל ולקרוא שוב את התשובה לפני מעבר.",
      knowledge: "להוסיף כרטיסיות לחומר החסר ולחזור עליהן מחר.",
      misunderstanding: "להסביר את המושג במילים שלך (פיינמן) ולבדוק את הפערים.",
      method: "לכתוב לכל סוג שאלה את שיטת הפתרון המתאימה.",
      time: "לתרגל עם טיימר ולדלג על שאלה תקועה.",
      misread: "לסמן מילות מפתח בשאלה (\"לא\", \"הכי\", יחידות).",
    };
    if (tips[top[0]]) plan.push(tips[top[0]]);
  }
  if (!plan.length) plan.push("ביצועים טובים! הצעד הבא: שאלות ברמה קשה יותר או בעיות חדשות (transfer).");
  plan.push("לעשות מבחן המשך בעוד 2-3 ימים כדי לבדוק שהשיפור נשמר.");
  return plan;
}
