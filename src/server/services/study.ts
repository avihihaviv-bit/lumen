import "server-only";
import { revalidatePath } from "next/cache";
import { XP_RULES } from "@/lib/domain/gamification";
import { localDateISO } from "@/lib/dates";
import { getCurrentUser } from "../auth";
import { evaluateAchievements, grantXp } from "./xp";
import { studyMinutesByDay } from "./stats";

/** XP for study time (≥5 min) plus a once-a-day bonus when the daily goal is reached. */
export async function awardStudyXp(userId: string, sessionId: string, minutes: number) {
  let xp = 0;
  if (minutes >= 5) xp += await grantXp(userId, "study", sessionId, Math.min(XP_RULES.studySessionCap, minutes * XP_RULES.studyPerMinute));
  const user = await getCurrentUser();
  if (user) {
    const today = localDateISO(new Date(), user.prefs.timezone);
    const todayMin = (await studyMinutesByDay(userId, user.prefs.timezone, today)).get(today) ?? 0;
    if (todayMin >= user.prefs.dailyGoalMinutes) xp += await grantXp(userId, "daily_goal", today, XP_RULES.dailyGoal);
    await evaluateAchievements(userId, user.prefs.timezone);
  }
  revalidatePath("/dashboard");
  return xp;
}

