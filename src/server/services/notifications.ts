import "server-only";
import { and, count, desc, eq, gte, isNull, lte } from "drizzle-orm";
import { db } from "@/db";
import { exams, notifications, tasks } from "@/db/schema";
import { daysBetween, localDateISO, localMinutesNow, timeToMinutes, relativeDaysHe } from "@/lib/dates";
import type { CurrentUser } from "../auth";
import { activeDays, dueCardCount, studyMinutesByDay } from "./stats";
import { computeStreak } from "@/lib/domain/gamification";

type NewNotif = { kind: string; title: string; body: string; href: string; dedupeKey: string };

/**
 * Generates due reminders based on real data and the user's preferences.
 * Dedupe keys guarantee each reminder appears at most once, and at most
 * three new reminders are created per sync to avoid notification spam.
 */
export async function syncNotifications(user: CurrentUser) {
  const p = user.prefs.notifications;
  const tz = user.prefs.timezone;
  const today = localDateISO(new Date(), tz);
  const afterReminder = localMinutesNow(new Date(), tz) >= timeToMinutes(p.reminderTime || "17:00");
  const out: NewNotif[] = [];

  if (p.exams) {
    const upcoming = await db.select().from(exams).where(and(eq(exams.userId, user.id), gte(exams.date, today)));
    for (const e of upcoming) {
      const d = daysBetween(today, e.date);
      if ([0, 1, 3, 7].includes(d))
        out.push({
          kind: "exam",
          title: `${e.title}: ${relativeDaysHe(d)}`,
          body: d === 0 ? "בהצלחה! נשימה עמוקה, קראו כל שאלה בעיון." : "בדקו את התוכנית היומית — היא כבר מתעדפת את נושאי המבחן.",
          href: "/coach",
          dedupeKey: `exam:${e.id}:${d}`,
        });
    }
  }
  if (p.tasks) {
    const open = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.userId, user.id), isNull(tasks.completedAt), lte(tasks.dueDate, today)));
    // A long list becomes one notice: before, every page added three more until all were in the bell.
    if (open.length > 2)
      out.push({ kind: "task", title: `${open.length} משימות להיום או באיחור`, body: open.slice(0, 3).map((t) => t.title).join(" · "), href: "/schedule?tab=tasks", dedupeKey: `tasks:${today}` });
    else for (const t of open)
      out.push({
        kind: "task",
        title: t.dueDate === today ? `להגשה היום: ${t.title}` : `באיחור: ${t.title}`,
        body: "",
        href: "/schedule?tab=tasks",
        dedupeKey: `task:${t.id}:${today}`,
      });
  }
  if (p.reviews) {
    const due = await dueCardCount(user.id);
    if (due >= 10)
      out.push({ kind: "review", title: `${due} כרטיסיות ממתינות לחזרה`, body: "חזרה קצרה עכשיו שומרת על הזיכרון.", href: "/flashcards/review", dedupeKey: `reviews:${today}` });
  }
  if (afterReminder && (p.dailyGoal || p.streak)) {
    const minutes = (await studyMinutesByDay(user.id, tz, today)).get(today) ?? 0;
    if (p.dailyGoal && minutes < user.prefs.dailyGoalMinutes)
      out.push({
        kind: "goal",
        title: "עוד לא הגעת ליעד היומי",
        body: `${minutes} מתוך ${user.prefs.dailyGoalMinutes} דקות. גם 10 דקות זה התקדמות.`,
        href: "/coach",
        dedupeKey: `goal:${today}`,
      });
    if (p.streak) {
      const days = await activeDays(user.id, tz);
      const s = computeStreak(days, today);
      if (s.current >= 2 && !days.has(today))
        out.push({ kind: "streak", title: `רצף של ${s.current} ימים`, body: "פעילות קצרה היום תשמור עליו.", href: "/flashcards/review", dedupeKey: `streak:${today}` });
    }
  }

  let created = 0;
  for (const n of out) {
    if (created >= 3) break;
    const r = await db.insert(notifications).values({ ...n, userId: user.id }).onConflictDoNothing().returning({ id: notifications.id });
    if (r.length) created++;
  }
}

export async function listNotifications(userId: string, limit = 30) {
  return db.select().from(notifications).where(eq(notifications.userId, userId)).orderBy(desc(notifications.createdAt)).limit(limit);
}

export async function unreadCount(userId: string) {
  const [r] = await db
    .select({ n: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return r.n;
}
