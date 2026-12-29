import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getCurrentUser } from "@/server/auth";

export const runtime = "nodejs";

/** Exports all of the user's data as JSON (data portability). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("נדרשת התחברות", { status: 401, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const id = user.id;
  const [subjects, topics, mastery, slots, exams, tasks, sessions, materials, cards, reviews, quizzes, questions, attempts, answers, conversations, messages, methods, xp, achievements, projects, notebooks, notebookPages, folders, researchSources, trickProgress, scrollBreaks, scrollLogs, studyAttempts, studyReviews, conceptMaps, dailyPlans, notifications] = await Promise.all([
    db.select().from(s.subjects).where(eq(s.subjects.userId, id)),
    db.select().from(s.topics).where(eq(s.topics.userId, id)),
    db.select().from(s.topicMastery).where(eq(s.topicMastery.userId, id)),
    db.select().from(s.timetableSlots).where(eq(s.timetableSlots.userId, id)),
    db.select().from(s.exams).where(eq(s.exams.userId, id)),
    db.select().from(s.tasks).where(eq(s.tasks.userId, id)),
    db.select().from(s.studySessions).where(eq(s.studySessions.userId, id)),
    db.select().from(s.materials).where(eq(s.materials.userId, id)),
    db.select().from(s.flashcards).where(eq(s.flashcards.userId, id)),
    db.select().from(s.flashcardReviews).where(eq(s.flashcardReviews.userId, id)),
    db.select().from(s.quizzes).where(eq(s.quizzes.userId, id)),
    db.select().from(s.quizQuestions).where(eq(s.quizQuestions.userId, id)),
    db.select().from(s.quizAttempts).where(eq(s.quizAttempts.userId, id)),
    db.select().from(s.attemptAnswers).where(eq(s.attemptAnswers.userId, id)),
    db.select().from(s.conversations).where(eq(s.conversations.userId, id)),
    db.select().from(s.messages).where(eq(s.messages.userId, id)),
    db.select().from(s.methodSessions).where(eq(s.methodSessions.userId, id)),
    db.select().from(s.xpTransactions).where(eq(s.xpTransactions.userId, id)),
    db.select().from(s.userAchievements).where(eq(s.userAchievements.userId, id)),
    db.select().from(s.projects).where(eq(s.projects.userId, id)),
    db.select().from(s.notebooks).where(eq(s.notebooks.userId, id)),
    db.select().from(s.notebookPages).where(eq(s.notebookPages.userId, id)),
    db.select().from(s.folders).where(eq(s.folders.userId, id)),
    db.select().from(s.researchSources).where(eq(s.researchSources.userId, id)),
    db.select().from(s.trickProgress).where(eq(s.trickProgress.userId, id)),
    db.select().from(s.scrollBreaks).where(eq(s.scrollBreaks.userId, id)),
    db.select().from(s.scrollLogs).where(eq(s.scrollLogs.userId, id)),
    db.select().from(s.studyAttempts).where(eq(s.studyAttempts.userId, id)),
    db.select().from(s.studyReviews).where(eq(s.studyReviews.userId, id)),
    db.select().from(s.conceptMaps).where(eq(s.conceptMaps.userId, id)),
    db.select().from(s.dailyPlans).where(eq(s.dailyPlans.userId, id)),
    db.select().from(s.notifications).where(eq(s.notifications.userId, id)),
  ]);
  const body = JSON.stringify(
    { exportedAt: new Date().toISOString(), user: { email: user.email, name: user.name }, preferences: user.prefs, subjects, topics, mastery, slots, exams, tasks, sessions, materials, cards, reviews, quizzes, questions, attempts, answers, conversations, messages, methods, xp, achievements, projects, notebooks, notebookPages, folders, researchSources, trickProgress, scrollBreaks, scrollLogs, studyAttempts, studyReviews, conceptMaps, dailyPlans, notifications },
    null,
    2,
  );
  return new Response(body, { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="lumen-export-${new Date().toISOString().slice(0, 10)}.json"` } });
}
