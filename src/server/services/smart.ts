import "server-only";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { conceptMaps, studyAttempts, studyReviews } from "@/db/schema";
import { analyze, type Attempt } from "@/lib/smart/analysis";
import { SMART_SUBJECTS } from "@/lib/smart/methods";

export async function loadAttempts(userId: string, days = 120): Promise<Attempt[]> {
  const rows = await db
    .select({ subject: studyAttempts.subject, method: studyAttempts.method, topic: studyAttempts.topic, correct: studyAttempts.correct, score: studyAttempts.score, hintsUsed: studyAttempts.hintsUsed, createdAt: studyAttempts.createdAt, mistake: studyAttempts.mistake })
    .from(studyAttempts)
    .where(and(eq(studyAttempts.userId, userId), gte(studyAttempts.createdAt, new Date(Date.now() - days * 864e5))))
    .orderBy(desc(studyAttempts.createdAt))
    .limit(5000);
  return rows.map((r) => ({ ...r, mistake: r.mistake ?? null }));
}

/** Items whose review is due, counted per subject + method. */
export async function dueSummary(userId: string) {
  return db
    .select({ subject: studyReviews.subject, method: studyReviews.method, n: sql<number>`count(*)::int` })
    .from(studyReviews)
    .where(and(eq(studyReviews.userId, userId), lte(studyReviews.dueAt, new Date())))
    .groupBy(studyReviews.subject, studyReviews.method);
}

/** Every scheduled item of one subject (for SR trainers and the "forgotten words" list). */
export async function reviewsFor(userId: string, subject: string) {
  return db
    .select({ itemKey: studyReviews.itemKey, method: studyReviews.method, topic: studyReviews.topic, label: studyReviews.label, dueAt: studyReviews.dueAt, intervalDays: studyReviews.intervalDays, lapses: studyReviews.lapses, lastScore: studyReviews.lastScore, reps: studyReviews.reps })
    .from(studyReviews)
    .where(and(eq(studyReviews.userId, userId), eq(studyReviews.subject, subject)))
    .orderBy(studyReviews.dueAt);
}

export async function upcomingReviews(userId: string) {
  return db
    .select({ itemKey: studyReviews.itemKey, subject: studyReviews.subject, method: studyReviews.method, topic: studyReviews.topic, label: studyReviews.label, dueAt: studyReviews.dueAt, intervalDays: studyReviews.intervalDays, lastScore: studyReviews.lastScore })
    .from(studyReviews)
    .where(eq(studyReviews.userId, userId))
    .orderBy(studyReviews.dueAt)
    .limit(400);
}

export async function mapsFor(userId: string, subject: string) {
  return db.select().from(conceptMaps).where(and(eq(conceptMaps.userId, userId), eq(conceptMaps.subject, subject))).orderBy(desc(conceptMaps.updatedAt)).limit(30);
}

export async function smartAnalysis(userId: string, tz: string) {
  return analyze(await loadAttempts(userId), new Date(), tz);
}

/** A short text of the student's Smart Study data, for the AI coach's context. */
export async function smartCoachText(userId: string, tz: string) {
  const [a, due] = await Promise.all([smartAnalysis(userId, tz), dueSummary(userId)]);
  if (!a.total) return "אין עדיין תרגולים במערכת הלימוד החכמה.";
  const he = (s: string) => SMART_SUBJECTS.find((x) => x.key === s)?.he ?? s;
  const lines = [
    `סה״כ ${a.total} תשובות, ${a.correct} נכונות.`,
    ...a.subjects.filter((s) => s.n).map((s) => `- ${s.he}: ${s.n} תשובות, דיוק ${s.acc}%. שיטות: ${s.methods.filter((m) => m.n).map((m) => `${m.he} ${m.acc}% (${m.n})`).join(", ")}${s.verdict === "memorizing" ? ". נראה שיש שינון בלי הבנה (זיכרון " + s.memoryAcc + "%, הבנה " + s.understandingAcc + "%)" : s.verdict === "understands" ? ". מבין לעומק" : ""}`),
    a.weak.length ? `נושאים חלשים: ${a.weak.slice(0, 6).map((t) => `${t.topic} (${he(t.subject)}) ${t.acc}%`).join(", ")}` : "",
    a.strong.length ? `נושאים חזקים: ${a.strong.slice(0, 6).map((t) => `${t.topic} (${he(t.subject)})`).join(", ")}` : "",
    due.length ? `חזרות שהגיע זמנן: ${due.map((d) => `${he(d.subject)} ${d.n}`).join(", ")}` : "",
    a.mistakes.length ? `טעויות אחרונות:\n${a.mistakes.slice(0, 6).map((m) => `  • ${m.mistake!.q} — ענה ${m.mistake!.given}, נכון: ${m.mistake!.right}`).join("\n")}` : "",
  ];
  return lines.filter(Boolean).join("\n");
}
