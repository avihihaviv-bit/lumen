import "server-only";
import { and, asc, desc, eq, gte, isNull } from "drizzle-orm";
import { db } from "@/db";
import { exams, subjects, tasks, userAchievements } from "@/db/schema";
import { addDaysISO, daysBetween, localDateISO } from "@/lib/dates";
import { levelFromXp, levelTitle, ACHIEVEMENTS } from "@/lib/domain/gamification";
import { retention } from "@/lib/domain/mastery";
import type { CurrentUser } from "../auth";
import { dueCardCount, getStreak, studyMinutesByDay, weekStart } from "./stats";
import { totalXp } from "./xp";
import { getTodayPlan, loadTopicsWithMastery } from "./plan";

export async function getDashboard(user: CurrentUser) {
  const tz = user.prefs.timezone;
  const today = localDateISO(new Date(), tz);
  const wkStart = weekStart(today);
  const [xp, streak, minutesMap, plan, examRows, taskRows, due, topicsList, achievements] = await Promise.all([
    totalXp(user.id),
    getStreak(user.id, tz),
    studyMinutesByDay(user.id, tz, addDaysISO(today, -13)),
    getTodayPlan(user),
    db
      .select({ e: exams, s: subjects })
      .from(exams)
      .leftJoin(subjects, eq(subjects.id, exams.subjectId))
      .where(and(eq(exams.userId, user.id), gte(exams.date, today)))
      .orderBy(asc(exams.date))
      .limit(4),
    db
      .select({ t: tasks, s: subjects })
      .from(tasks)
      .leftJoin(subjects, eq(subjects.id, tasks.subjectId))
      .where(and(eq(tasks.userId, user.id), isNull(tasks.completedAt)))
      .orderBy(asc(tasks.dueDate), asc(tasks.priority))
      .limit(6),
    dueCardCount(user.id),
    loadTopicsWithMastery(user.id),
    db.select().from(userAchievements).where(eq(userAchievements.userId, user.id)).orderBy(desc(userAchievements.unlockedAt)).limit(3),
  ]);

  const week: { date: string; minutes: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const d = addDaysISO(wkStart, i);
    week.push({ date: d, minutes: minutesMap.get(d) ?? 0 });
  }
  const weekMinutes = week.reduce((a, d) => a + d.minutes, 0);

  const now = new Date();
  const practiced = topicsList.filter((t) => t.attempts > 0);
  const weak = [...practiced].sort((a, b) => a.understanding - b.understanding).filter((t) => t.understanding < 60).slice(0, 4);
  const reviewDue = topicsList
    .map((t) => ({ ...t, retention: retention(t, now) }))
    .filter((t) => t.dueCards > 0 || (t.lastSuccessAt && t.retention < 0.6))
    .sort((a, b) => b.dueCards - a.dueCards || a.retention - b.retention)
    .slice(0, 4);

  const lv = levelFromXp(xp);
  return {
    today,
    xp,
    level: { ...lv, title: levelTitle(lv.level) },
    streak,
    todayMinutes: minutesMap.get(today) ?? 0,
    goalMinutes: user.prefs.dailyGoalMinutes,
    week,
    weekMinutes,
    plan,
    exams: examRows.map(({ e, s }) => ({ ...e, subjectName: s?.name ?? null, color: s?.color ?? null, days: daysBetween(today, e.date) })),
    tasks: taskRows.map(({ t, s }) => ({ ...t, subjectName: s?.name ?? null, days: t.dueDate ? daysBetween(today, t.dueDate) : null })),
    dueCards: due,
    weak,
    reviewDue,
    topicsCount: topicsList.length,
    achievements: achievements.map((a) => ({ ...ACHIEVEMENTS.find((d) => d.key === a.key)!, unlockedAt: a.unlockedAt })).filter((a) => a.key),
  };
}
