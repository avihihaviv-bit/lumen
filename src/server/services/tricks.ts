import "server-only";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { quizAttempts, quizzes } from "@/db/schema";
import { TRICKS } from "@/content/tricks";

export async function trickScores(userId: string) {
  const rows = await db
    .select({ title: quizzes.title, score: quizAttempts.score })
    .from(quizAttempts)
    .innerJoin(quizzes, eq(quizzes.id, quizAttempts.quizId))
    .where(and(eq(quizAttempts.userId, userId), eq(quizzes.track, "trick"), isNotNull(quizAttempts.submittedAt)))
    .orderBy(desc(quizAttempts.submittedAt));
  const best = new Map<string, number>();
  for (const r of rows) {
    const t = TRICKS.find((x) => r.title === `טריק: ${x.name}`);
    if (t) best.set(t.id, Math.max(best.get(t.id) ?? 0, Math.round(r.score ?? 0)));
  }
  return best;
}

