import "server-only";
import { desc, and, eq, gte, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { attemptAnswers, exams, flashcardReviews, quizAttempts, quizQuestions, quizzes, studySessions, subjects } from "@/db/schema";
import { addDaysISO, daysBetween, localDateISO } from "@/lib/dates";
import { generateInsights, type InsightInput } from "@/lib/domain/insights";
import { retention } from "@/lib/domain/mastery";
import { he } from "@/i18n/he";
import type { CurrentUser } from "../auth";
import { loadTopicsWithMastery } from "./plan";
import { dueCardCount, getStreak, studyMinutesByDay, weekStart } from "./stats";

const ld = (col: unknown, tz: string) => sql<string>`to_char((${col} at time zone ${tz})::date, 'YYYY-MM-DD')`;

/** Answer-level rows for the last N days (accuracy per subject/topic/week). */
async function answerRows(userId: string, sinceDays: number, tz: string) {
  const since = new Date(Date.now() - sinceDays * 864e5);
  return db
    .select({
      day: ld(sql`coalesce(${quizAttempts.submittedAt}, ${quizAttempts.startedAt})`, tz),
      score: sql<number>`coalesce(${attemptAnswers.score}, case when ${attemptAnswers.isCorrect} then 1 else 0 end)`,
      answered: sql<boolean>`${attemptAnswers.response} is not null and ${attemptAnswers.response} <> ''`,
      mistake: attemptAnswers.mistakeType,
      topicId: quizQuestions.topicId,
      subjectId: quizzes.subjectId,
    })
    .from(attemptAnswers)
    .innerJoin(quizAttempts, eq(quizAttempts.id, attemptAnswers.attemptId))
    .innerJoin(quizQuestions, eq(quizQuestions.id, attemptAnswers.questionId))
    .innerJoin(quizzes, eq(quizzes.id, quizAttempts.quizId))
    // Graded answers count even if the student left the quiz before submitting it.
    .where(and(eq(attemptAnswers.userId, userId), isNotNull(attemptAnswers.score), gte(quizAttempts.startedAt, since)));
}

const acc = (rows: { score: number }[]) => ({ acc: rows.length ? rows.reduce((a, r) => a + Number(r.score), 0) / rows.length : 0, n: rows.length });

export async function getInsights(user: CurrentUser) {
  const tz = user.prefs.timezone;
  const today = localDateISO(new Date(), tz);
  const wk = weekStart(today);
  const prevWk = addDaysISO(wk, -7);
  const [rows, minutes, subs, topicsList, ex, cardRows, due, streak] = await Promise.all([
    answerRows(user.id, 35, tz),
    studyMinutesByDay(user.id, tz, prevWk),
    db.select().from(subjects).where(eq(subjects.userId, user.id)),
    loadTopicsWithMastery(user.id),
    db.select().from(exams).where(and(eq(exams.userId, user.id), gte(exams.date, today))),
    db
      .select({ rating: flashcardReviews.rating })
      .from(flashcardReviews)
      .where(and(eq(flashcardReviews.userId, user.id), gte(flashcardReviews.reviewedAt, new Date(wk + "T00:00:00Z")))),
    dueCardCount(user.id),
    getStreak(user.id, tz),
  ]);
  const answered = rows.filter((r) => r.answered || r.score !== null);
  const thisW = answered.filter((r) => r.day >= wk);
  const lastW = answered.filter((r) => r.day >= prevWk && r.day < wk);
  let mThis = 0,
    mLast = 0;
  for (const [d, m] of minutes) {
    if (d >= wk) mThis += m;
    else if (d >= prevWk) mLast += m;
  }
  const mistakeCounts = new Map<string, number>();
  const topicMistakes = new Map<string, number>();
  for (const r of rows) {
    if (Number(r.score) < 0.6 && r.mistake) mistakeCounts.set(r.mistake, (mistakeCounts.get(r.mistake) ?? 0) + 1);
    if (Number(r.score) < 0.6 && r.topicId) topicMistakes.set(r.topicId, (topicMistakes.get(r.topicId) ?? 0) + 1);
  }
  const input: InsightInput = {
    subjectAccuracy: subs.map((s) => ({
      subjectId: s.id,
      name: s.name,
      thisWeek: acc(thisW.filter((r) => r.subjectId === s.id)),
      lastWeek: acc(lastW.filter((r) => r.subjectId === s.id)),
    })),
    minutesThisWeek: mThis,
    minutesLastWeek: mLast,
    accuracyThisWeek: acc(thisW),
    accuracyLastWeek: acc(lastW),
    mistakeCounts: [...mistakeCounts].map(([type, count]) => ({ type, label: he.mistakes[type as keyof typeof he.mistakes] ?? type, count })),
    topicMistakes: [...topicMistakes].map(([id, count]) => ({ topicName: topicsList.find((t) => t.id === id)?.name ?? "", count })).filter((t) => t.topicName),
    upcomingExams: ex.map((e) => {
      const covered = topicsList.filter((t) => (e.topicIds.length ? e.topicIds.includes(t.id) : t.subjectId === e.subjectId));
      return {
        title: e.title,
        days: daysBetween(today, e.date),
        weakTopics: covered.filter((t) => t.understanding < 60).sort((a, b) => a.understanding - b.understanding).map((t) => ({ id: t.id, name: t.name, understanding: t.understanding })),
      };
    }),
    cardRetention: { thisWeek: { acc: cardRows.length ? cardRows.filter((r) => r.rating >= 2).length / cardRows.length : 0, n: cardRows.length } },
    dueCards: due,
    streak: streak.current,
  };
  return generateInsights(input);
}

export async function getAnalytics(user: CurrentUser) {
  const tz = user.prefs.timezone;
  const today = localDateISO(new Date(), tz);
  const since30 = addDaysISO(today, -29);
  const since84 = addDaysISO(weekStart(today), -77);
  const [minutes, rows, subs, topicsList, attempts, sessionsBySubject, reviews, ex, streak, insights] = await Promise.all([
    studyMinutesByDay(user.id, tz, since84),
    answerRows(user.id, 84, tz),
    db.select().from(subjects).where(eq(subjects.userId, user.id)),
    loadTopicsWithMastery(user.id),
    db
      .select({ id: quizAttempts.id, score: quizAttempts.score, at: quizAttempts.submittedAt, mode: quizAttempts.mode, title: quizzes.title, subjectId: quizzes.subjectId, track: quizzes.track })
      .from(quizAttempts)
      .innerJoin(quizzes, eq(quizzes.id, quizAttempts.quizId))
      .where(and(eq(quizAttempts.userId, user.id), isNotNull(quizAttempts.submittedAt)))
      .orderBy(desc(quizAttempts.submittedAt))
      .limit(200),
    db
      .select({ subjectId: studySessions.subjectId, m: sql<number>`sum(${studySessions.durationMinutes})::int` })
      .from(studySessions)
      .where(and(eq(studySessions.userId, user.id), gte(studySessions.startedAt, new Date(since30 + "T00:00:00Z"))))
      .groupBy(studySessions.subjectId),
    db
      .select({ day: ld(flashcardReviews.reviewedAt, tz), rating: flashcardReviews.rating })
      .from(flashcardReviews)
      .where(and(eq(flashcardReviews.userId, user.id), gte(flashcardReviews.reviewedAt, new Date(since84 + "T00:00:00Z")))),
    db.select().from(exams).where(and(eq(exams.userId, user.id), gte(exams.date, today))),
    getStreak(user.id, tz),
    getInsights(user),
  ]);

  const daily = Array.from({ length: 30 }, (_, i) => {
    const d = addDaysISO(since30, i);
    return { date: d, minutes: minutes.get(d) ?? 0 };
  });
  const weekly = Array.from({ length: 12 }, (_, i) => {
    const ws = addDaysISO(since84, i * 7);
    let m = 0;
    for (let k = 0; k < 7; k++) m += minutes.get(addDaysISO(ws, k)) ?? 0;
    const wr = rows.filter((r) => r.day >= ws && r.day < addDaysISO(ws, 7));
    const rv = reviews.filter((r) => r.day >= ws && r.day < addDaysISO(ws, 7));
    const mistakes: Record<string, number> = {};
    for (const r of wr) if (Number(r.score) < 0.6 && r.mistake) mistakes[r.mistake] = (mistakes[r.mistake] ?? 0) + 1;
    return {
      week: ws,
      minutes: m,
      accuracy: wr.length ? Math.round(acc(wr).acc * 100) : null,
      answers: wr.length,
      retention: rv.length ? Math.round((rv.filter((r) => r.rating >= 2).length / rv.length) * 100) : null,
      reviews: rv.length,
      ...mistakes,
    };
  });

  // Minutes by subject: study sessions (quiz time attributed via quiz subject)
  const bySubject = subs.map((s) => ({ name: s.name, color: s.color, minutes: sessionsBySubject.find((r) => r.subjectId === s.id)?.m ?? 0 }));
  const unassigned = sessionsBySubject.find((r) => r.subjectId === null)?.m ?? 0;
  if (unassigned) bySubject.push({ name: "כללי", color: "slate", minutes: unassigned });

  const now = new Date();
  const mastery = topicsList.map((t) => ({ id: t.id, name: t.name, subject: t.subjectName, understanding: Math.round(t.understanding), level: t.level, retention: Math.round(retention(t, now) * 100), attempts: t.attempts }));

  const readiness = ex.map((e) => {
    const covered = topicsList.filter((t) => (e.topicIds.length ? e.topicIds.includes(t.id) : t.subjectId === e.subjectId));
    // Readiness = coverage-weighted understanding discounted by forgetting.
    const score = covered.length ? covered.reduce((a, t) => a + t.understanding * (0.6 + 0.4 * retention(t, now)), 0) / covered.length : 0;
    const untested = covered.filter((t) => t.attempts === 0).length;
    return { id: e.id, title: e.title, days: daysBetween(today, e.date), readiness: Math.round(score), topics: covered.length, untested, weakest: covered.sort((a, b) => a.understanding - b.understanding).slice(0, 3).map((t) => t.name) };
  });

  return {
    daily,
    weekly,
    bySubject,
    scores: [...attempts].reverse().map((a) => ({ id: a.id, date: localDateISO(a.at!, tz), score: Math.round(a.score ?? 0), title: a.title, mode: a.mode })),
    mastery,
    readiness,
    streak,
    insights,
    totals: {
      minutes30: daily.reduce((a, d) => a + d.minutes, 0),
      answers: rows.length,
      accuracy: rows.length ? Math.round(acc(rows).acc * 100) : null,
      reviews: reviews.length,
    },
  };
}
