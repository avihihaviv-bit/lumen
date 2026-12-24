import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { methodSessions } from "@/db/schema";
import { baseLessonId } from "@/lib/lessons/types";
import { LEVEL_TOPICS, computeLevel, type LevelEvent, type LevelTopic } from "@/lib/domain/english-level";

const IDS = LEVEL_TOPICS.map((t) => t.id) as string[];

/** The student's English level from their real level checks and finished lessons. */
export async function loadEnglishLevel(userId: string) {
  const rows = await db
    .select({ method: methodSessions.method, input: methodSessions.input, score: methodSessions.score, result: methodSessions.result, at: methodSessions.createdAt })
    .from(methodSessions)
    .where(and(eq(methodSessions.userId, userId), inArray(methodSessions.method, ["placement", "lesson"])));
  const events: LevelEvent[] = [];
  for (const r of rows) {
    if (r.method === "placement") {
      const by = (r.result as { byTopic?: Partial<Record<LevelTopic, number>> } | null)?.byTopic;
      if (by) events.push({ at: r.at, source: "placement", byTopic: by });
    } else if (IDS.includes(baseLessonId(r.input)) && typeof r.score === "number") {
      // A lesson's test counts for the same topic as the lesson.
      events.push({ at: r.at, source: "lesson", byTopic: { [baseLessonId(r.input) as LevelTopic]: Math.round(r.score) } });
    }
  }
  return computeLevel(events);
}

/** One line for AI prompts: level and per-topic scores, or that it isn't known yet. */
export function levelForPrompt(l: Awaited<ReturnType<typeof loadEnglishLevel>>) {
  if (!l.level) return "רמת האנגלית של התלמיד עדיין לא נבדקה.";
  const he = { beginner: "מתחיל", intermediate: "בינוני", advanced: "מתקדם" }[l.level];
  const parts = l.topics.map((t) => `${t.name}: ${t.score === null ? "לא נבדק" : `${t.score}%`}`).join(", ");
  return `רמת האנגלית של התלמיד: ${he} (${l.pct}%, לפי תשובות אמיתיות). לפי נושא: ${parts}.`;
}
