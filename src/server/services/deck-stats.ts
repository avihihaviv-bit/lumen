import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { methodSessions } from "@/db/schema";
import type { DeckStats } from "@/components/lessons/deck-library";

/** Real results of the given built-in decks: last score, best score and how many times. */
export async function loadDeckStats(userId: string, ids: string[]): Promise<DeckStats> {
  const rows = await db
    .select({ input: methodSessions.input, score: methodSessions.score })
    .from(methodSessions)
    .where(and(eq(methodSessions.userId, userId), eq(methodSessions.method, "lesson"), inArray(methodSessions.input, ids)))
    .orderBy(desc(methodSessions.createdAt));
  const stats: DeckStats = {};
  for (const r of rows) {
    const pct = Math.round(r.score ?? 0);
    const s = (stats[r.input] ??= { last: pct, best: pct, count: 0 }); // newest first
    s.best = Math.max(s.best, pct);
    s.count++;
  }
  return stats;
}
