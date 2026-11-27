import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { topicMastery, topics } from "@/db/schema";
import { applyEvent, emptyMastery, type MasteryEvent, type MasteryState } from "@/lib/domain/mastery";
import { XP_RULES } from "@/lib/domain/gamification";
import { grantXp } from "./xp";

type Row = typeof topicMastery.$inferSelect;

export function rowToState(r: Row | undefined | null): MasteryState {
  if (!r) return emptyMastery();
  return {
    understanding: r.understanding,
    attempts: r.attempts,
    correct: r.correct,
    recentAccuracy: r.recentAccuracy,
    confidence: r.confidence,
    stabilityDays: r.stabilityDays,
    level: r.level as MasteryState["level"],
    levelScores: r.levelScores,
    mistakes: r.mistakes,
    lastReviewedAt: r.lastReviewedAt,
    lastSuccessAt: r.lastSuccessAt,
    failStreak: r.failStreak,
  };
}

/** Applies a learning event to a topic's mastery. Verifies the topic belongs to the user. */
export async function recordMasteryEvent(userId: string, topicId: string, ev: MasteryEvent) {
  const [topic] = await db
    .select({ id: topics.id })
    .from(topics)
    .where(and(eq(topics.id, topicId), eq(topics.userId, userId)))
    .limit(1);
  if (!topic) return null;
  const [existing] = await db.select().from(topicMastery).where(eq(topicMastery.topicId, topicId)).limit(1);
  const prev = rowToState(existing);
  const next = applyEvent(prev, ev);
  const values = { ...next, topicId, userId, updatedAt: new Date() };
  await db.insert(topicMastery).values(values).onConflictDoUpdate({ target: topicMastery.topicId, set: values });

  if (next.level !== prev.level) {
    if (next.level === "apply") await grantXp(userId, "mastery_apply", topicId, XP_RULES.masteryApply);
    if (next.level === "transfer") await grantXp(userId, "mastery_transfer", topicId, XP_RULES.masteryTransfer);
  }
  return next;
}
