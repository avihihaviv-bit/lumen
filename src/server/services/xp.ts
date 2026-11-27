import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { notifications, userAchievements, xpTransactions } from "@/db/schema";
import { ACHIEVEMENTS, unlockedKeys, WEEKLY_CHALLENGES, XP_RULES } from "@/lib/domain/gamification";
import { localDateISO } from "@/lib/dates";
import { getStatsSnapshot, weekStart, weeklyStats } from "./stats";

/**
 * Grants XP idempotently: a (reason, refKey) pair can only ever pay out once,
 * so repeating an action (or clicking a button twice) never farms XP.
 * Returns the amount actually granted (0 if already granted).
 */
export async function grantXp(userId: string, reason: string, refKey: string, amount: number): Promise<number> {
  if (amount <= 0) return 0;
  const rows = await db
    .insert(xpTransactions)
    .values({ userId, reason, refKey, amount: Math.round(amount) })
    .onConflictDoNothing()
    .returning({ amount: xpTransactions.amount });
  return rows[0]?.amount ?? 0;
}

export async function totalXp(userId: string): Promise<number> {
  const [r] = await db
    .select({ total: sql<number>`coalesce(sum(${xpTransactions.amount}), 0)::int` })
    .from(xpTransactions)
    .where(eq(xpTransactions.userId, userId));
  return r?.total ?? 0;
}

/** Checks achievement conditions against real stats and unlocks new ones. */
export async function evaluateAchievements(userId: string, tz: string): Promise<string[]> {
  await evaluateWeeklyChallenges(userId, tz);
  const stats = await getStatsSnapshot(userId, tz);
  const keys = unlockedKeys(stats);
  if (!keys.length) return [];
  const inserted = await db
    .insert(userAchievements)
    .values(keys.map((key) => ({ userId, key })))
    .onConflictDoNothing()
    .returning({ key: userAchievements.key });
  for (const { key } of inserted) {
    const def = ACHIEVEMENTS.find((a) => a.key === key);
    if (!def) continue;
    await grantXp(userId, "achievement", key, 40);
    await db
      .insert(notifications)
      .values({ userId, kind: "achievement", title: `הישג חדש: ${def.title}`, body: def.description, href: "/achievements", dedupeKey: `ach:${key}` })
      .onConflictDoNothing();
  }
  return inserted.map((r) => r.key);
}

export async function hasAchievement(userId: string, key: string) {
  const r = await db
    .select()
    .from(userAchievements)
    .where(and(eq(userAchievements.userId, userId), eq(userAchievements.key, key)))
    .limit(1);
  return r.length > 0;
}

/** Grants XP once per completed weekly challenge (keyed by week start). */
export async function evaluateWeeklyChallenges(userId: string, tz: string) {
  const ws = weekStart(localDateISO(new Date(), tz));
  const w = await weeklyStats(userId, tz, ws);
  for (const c of WEEKLY_CHALLENGES) {
    if (c.value(w) >= c.target) {
      const got = await grantXp(userId, "weekly_challenge", `${ws}:${c.key}`, XP_RULES.weeklyChallenge);
      if (got)
        await db
          .insert(notifications)
          .values({ userId, kind: "achievement", title: `אתגר שבועי הושלם: ${c.title}`, body: `+${got} XP`, href: "/achievements", dedupeKey: `wk:${ws}:${c.key}` })
          .onConflictDoNothing();
    }
  }
  return { week: ws, stats: w };
}
