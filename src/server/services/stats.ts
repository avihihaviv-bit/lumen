import "server-only";
import { and, count, countDistinct, eq, gte, isNotNull, lte, sql, lt } from "drizzle-orm";
import { db } from "@/db";
import {
  flashcardReviews,
  flashcards,
  materials,
  methodSessions,
  quizAttempts,
  quizzes,
  scrollBreaks,
  studySessions,
  topicMastery,
  trickProgress,
  studyAttempts,
} from "@/db/schema";
import { computeStreak, type StatsSnapshot } from "@/lib/domain/gamification";
import { addDaysISO, localDateISO } from "@/lib/dates";

const localDate = (col: unknown, tz: string) => sql<string>`to_char((${col} at time zone ${tz})::date, 'YYYY-MM-DD')`;

/** Minutes per local day: logged study sessions + time spent in quizzes/exams. */
export async function studyMinutesByDay(userId: string, tz: string, sinceISO: string): Promise<Map<string, number>> {
  const since = new Date(sinceISO + "T00:00:00Z");
  since.setUTCDate(since.getUTCDate() - 1);
  const s = await db
    .select({ d: localDate(studySessions.startedAt, tz), m: sql<number>`sum(${studySessions.durationMinutes})::int` })
    .from(studySessions)
    .where(and(eq(studySessions.userId, userId), gte(studySessions.startedAt, since)))
    .groupBy(sql`1`);
  const q = await db
    .select({ d: localDate(quizAttempts.submittedAt, tz), m: sql<number>`round(sum(${quizAttempts.durationSec}) / 60.0)::int` })
    .from(quizAttempts)
    .where(and(eq(quizAttempts.userId, userId), isNotNull(quizAttempts.submittedAt), gte(quizAttempts.submittedAt, since)))
    .groupBy(sql`1`);
  const out = new Map<string, number>();
  for (const r of [...s, ...q]) if (r.d >= sinceISO) out.set(r.d, (out.get(r.d) ?? 0) + (r.m ?? 0));
  return out;
}

/** Days with meaningful learning activity (used for streaks). */
export async function activeDays(userId: string, tz: string): Promise<Set<string>> {
  const since = new Date(Date.now() - 400 * 864e5);
  const [a, b, c, d, e] = await Promise.all([
    db
      .select({ d: localDate(studySessions.startedAt, tz) })
      .from(studySessions)
      .where(and(eq(studySessions.userId, userId), gte(studySessions.startedAt, since), gte(studySessions.durationMinutes, 5)))
      .groupBy(sql`1`),
    db
      .select({ d: localDate(flashcardReviews.reviewedAt, tz) })
      .from(flashcardReviews)
      .where(and(eq(flashcardReviews.userId, userId), gte(flashcardReviews.reviewedAt, since)))
      .groupBy(sql`1`)
      .having(sql`count(*) >= 5`),
    db
      .select({ d: localDate(quizAttempts.submittedAt, tz) })
      .from(quizAttempts)
      .where(and(eq(quizAttempts.userId, userId), isNotNull(quizAttempts.submittedAt), gte(quizAttempts.submittedAt, since)))
      .groupBy(sql`1`),
    db
      .select({ d: localDate(methodSessions.createdAt, tz) })
      .from(methodSessions)
      .where(and(eq(methodSessions.userId, userId), gte(methodSessions.createdAt, since)))
      .groupBy(sql`1`),
    // Smart Study practice: at least 3 answers in a day.
    db
      .select({ d: localDate(studyAttempts.createdAt, tz) })
      .from(studyAttempts)
      .where(and(eq(studyAttempts.userId, userId), gte(studyAttempts.createdAt, since)))
      .groupBy(sql`1`)
      .having(sql`count(*) >= 3`),
  ]);
  return new Set([...a, ...b, ...c, ...d, ...e].map((r) => r.d));
}

export async function getStreak(userId: string, tz: string) {
  return computeStreak(await activeDays(userId, tz), localDateISO(new Date(), tz));
}

export async function dueCardCount(userId: string, topicId?: string) {
  const conds = [eq(flashcards.userId, userId), lte(flashcards.dueAt, new Date())];
  if (topicId) conds.push(eq(flashcards.topicId, topicId));
  const [r] = await db.select({ n: count() }).from(flashcards).where(and(...conds));
  return r.n;
}

export async function getStatsSnapshot(userId: string, tz: string): Promise<StatsSnapshot> {
  const [
    [sess],
    [quizMinutes],
    [rev],
    [qz],
    [perfect],
    [examSims],
    [apply],
    [transfer],
    [methods],
    [research],
    [tricks],
    [breaks],
    streak,
    improvement,
  ] = await Promise.all([
    db.select({ n: count(), m: sql<number>`coalesce(sum(${studySessions.durationMinutes}),0)::int` }).from(studySessions).where(eq(studySessions.userId, userId)),
    db.select({ m: sql<number>`coalesce(round(sum(${quizAttempts.durationSec})/60.0),0)::int` }).from(quizAttempts).where(and(eq(quizAttempts.userId, userId), isNotNull(quizAttempts.submittedAt))),
    db.select({ n: count() }).from(flashcardReviews).where(eq(flashcardReviews.userId, userId)),
    db.select({ n: count() }).from(quizAttempts).where(and(eq(quizAttempts.userId, userId), isNotNull(quizAttempts.submittedAt))),
    db.select({ n: count() }).from(quizAttempts).where(and(eq(quizAttempts.userId, userId), eq(quizAttempts.score, 100), gte(quizAttempts.correct, 5))),
    db
      .select({ n: count() })
      .from(quizAttempts)
      .where(and(eq(quizAttempts.userId, userId), eq(quizAttempts.mode, "exam"), isNotNull(quizAttempts.submittedAt))),
    db.select({ n: count() }).from(topicMastery).where(and(eq(topicMastery.userId, userId), sql`${topicMastery.level} in ('apply','transfer')`)),
    db.select({ n: count() }).from(topicMastery).where(and(eq(topicMastery.userId, userId), eq(topicMastery.level, "transfer"))),
    db.select({ n: countDistinct(methodSessions.method) }).from(methodSessions).where(and(eq(methodSessions.userId, userId), sql`${methodSessions.method} <> 'placement'`)),
    db.select({ n: count() }).from(materials).where(and(eq(materials.userId, userId), eq(materials.origin, "research"))),
    db.select({ n: count() }).from(trickProgress).where(and(eq(trickProgress.userId, userId), isNotNull(trickProgress.learnedAt))),
    db.select({ n: count() }).from(scrollBreaks).where(and(eq(scrollBreaks.userId, userId), eq(scrollBreaks.completed, true))),
    getStreak(userId, tz),
    bestImprovement(userId),
  ]);
  return {
    totalStudyMinutes: (sess.m ?? 0) + (quizMinutes.m ?? 0),
    sessions: sess.n + qz.n,
    reviews: rev.n,
    quizzesCompleted: qz.n,
    perfectQuizzes: perfect.n,
    examSimulations: examSims.n,
    streak: streak.current,
    topicsApply: apply.n,
    topicsTransfer: transfer.n,
    bestImprovement: improvement,
    methodsUsed: methods.n,
    researchCount: research.n,
    tricksLearned: tricks.n,
    learningBreaks: breaks.n,
  };
}

/** Largest score gain between consecutive attempts on quizzes covering the same subject/track. */
async function bestImprovement(userId: string): Promise<number> {
  const rows = await db
    .select({ score: quizAttempts.score, subjectId: quizzes.subjectId, track: quizzes.track, at: quizAttempts.submittedAt })
    .from(quizAttempts)
    .innerJoin(quizzes, eq(quizzes.id, quizAttempts.quizId))
    .where(and(eq(quizAttempts.userId, userId), isNotNull(quizAttempts.submittedAt)))
    .orderBy(quizAttempts.submittedAt);
  const last = new Map<string, number>();
  let best = 0;
  for (const r of rows) {
    const key = `${r.track}:${r.subjectId ?? "-"}`;
    const prev = last.get(key);
    if (prev !== undefined && r.score !== null) best = Math.max(best, r.score - prev);
    if (r.score !== null) last.set(key, r.score);
  }
  return Math.round(best);
}

export async function weeklyStats(userId: string, tz: string, weekStartISO: string) {
  const end = addDaysISO(weekStartISO, 7);
  const byDay = await studyMinutesByDay(userId, tz, weekStartISO);
  let minutes = 0;
  for (const [d, m] of byDay) if (d < end) minutes += m;
  // The week starts at midnight where the student lives, in summer and in winter.
  const start = sql`(${weekStartISO}::timestamp at time zone ${tz})`;
  const until = sql`(${end}::timestamp at time zone ${tz})`;
  const [[rev], [qz]] = await Promise.all([
    db.select({ n: count() }).from(flashcardReviews).where(and(eq(flashcardReviews.userId, userId), gte(flashcardReviews.reviewedAt, start), lt(flashcardReviews.reviewedAt, until))),
    db.select({ n: count() }).from(quizAttempts).where(and(eq(quizAttempts.userId, userId), gte(quizAttempts.submittedAt, start), lt(quizAttempts.submittedAt, until))),
  ]);
  const days = [...(await activeDays(userId, tz))].filter((d) => d >= weekStartISO && d < end).length;
  return { minutes, reviews: rev.n, quizzes: qz.n, activeDays: days };
}

/** Sunday-based week start (Israeli school week). */
export function weekStart(todayISO: string): string {
  const wd = new Date(todayISO + "T12:00:00Z").getUTCDay();
  return addDaysISO(todayISO, -wd);
}
