import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { notifications, preferences, userAchievements, xpTransactions } from "@/db/schema";
import { ACHIEVEMENTS, unlockedKeys, WEEKLY_CHALLENGES, XP_RULES, writingSteps } from "@/lib/domain/gamification";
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

/**
 * XP for words written on a notebook page. Each step of a page counts once, so deleting and writing again
 * earns nothing, and there is a limit for a day.
 */
export async function awardWriting(userId: string, tz: string, pageId: string, before: number, after: number): Promise<number> {
  const from = writingSteps(before);
  const to = writingSteps(after);
  if (to <= from) return 0;
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(xpTransactions)
    .where(and(eq(xpTransactions.userId, userId), eq(xpTransactions.reason, "notebook"), sql`(${xpTransactions.createdAt} at time zone ${tz})::date = (now() at time zone ${tz})::date`));
  let left = XP_RULES.notebookWritingPerDay - (r?.n ?? 0);
  let xp = 0;
  for (let k = from + 1; k <= to && left > 0; k++) {
    const got = await grantXp(userId, "notebook", `${pageId}:${k}`, XP_RULES.notebookWriting);
    if (got) left--;
    xp += got;
  }
  return xp;
}

export async function totalXp(userId: string): Promise<number> {
  const [r] = await db
    .select({ total: sql<number>`coalesce(sum(${xpTransactions.amount}), 0)::int` })
    .from(xpTransactions)
    .where(eq(xpTransactions.userId, userId));
  return r?.total ?? 0;
}

/** A notice in the bell, unless the student turned achievement notices off. */
async function announce(userId: string, title: string, body: string, dedupeKey: string) {
  const [p] = await db.select({ n: preferences.notifications }).from(preferences).where(eq(preferences.userId, userId));
  if (p && p.n.achievements === false) return;
  await db.insert(notifications).values({ userId, kind: "achievement", title, body, href: "/achievements", dedupeKey }).onConflictDoNothing();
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
    await announce(userId, `הישג חדש: ${def.title}`, def.description, `ach:${key}`);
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
      if (got) await announce(userId, `אתגר שבועי הושלם: ${c.title}`, `+${got} XP`, `wk:${ws}:${c.key}`);
    }
  }
  return { week: ws, stats: w };
}
