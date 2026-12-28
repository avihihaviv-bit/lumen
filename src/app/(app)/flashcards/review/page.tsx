import { and, asc, eq, lte } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { flashcards, topics } from "@/db/schema";
import { ReviewSession } from "@/components/flashcards/review-session";

export const metadata = { title: "חזרה על כרטיסיות" };
const isId = (s?: string) => !!s && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ topic?: string; subject?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const topicId = isId(sp.topic) ? sp.topic : undefined;
  const subjectId = isId(sp.subject) ? sp.subject : undefined;
  const conds = [eq(flashcards.userId, user.id), lte(flashcards.dueAt, new Date())];
  if (topicId) conds.push(eq(flashcards.topicId, topicId));
  else if (subjectId) conds.push(eq(flashcards.subjectId, subjectId));
  const rows = await db
    .select({ c: flashcards, topicName: topics.name })
    .from(flashcards)
    .leftJoin(topics, eq(topics.id, flashcards.topicId))
    .where(and(...conds))
    .orderBy(asc(flashcards.dueAt))
    // All that are due: a cap here let many new cards hide reviews that are waiting behind them.
    .limit(1000);
  // Cap new cards per session to keep the workload realistic.
  let newCount = 0;
  const cards = rows
    .filter(({ c }) => (c.state === "new" ? ++newCount <= 20 : true))
    .slice(0, 80)
    .map(({ c, topicName }) => ({ id: c.id, front: c.front, back: c.back, imageUrl: c.imageUrl, state: c.state, intervalDays: c.intervalDays, ease: c.ease, reps: c.reps, lapses: c.lapses, topicName }));
  return (
    <div className="py-2">
      <h1 className="sr-only">חזרה על כרטיסיות</h1>
      <ReviewSession cards={cards} topicId={topicId} subjectId={subjectId} />
    </div>
  );
}
