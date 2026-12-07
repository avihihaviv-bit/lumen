import { and, asc, count, eq, gte, sql } from "drizzle-orm";
import { Layers, RotateCcw, CheckCircle2, AlertCircle, Brain } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { flashcardReviews, flashcards, subjects, topics } from "@/db/schema";
import { PageHeader } from "@/components/ui/misc";
import { StatTile } from "@/components/ui/card";
import { FlashcardsClient } from "@/components/flashcards/flashcards-client";
import { aiConfigured } from "@/server/ai";

export const metadata = { title: "כרטיסיות" };

export default async function FlashcardsPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const user = await requireUser();
  const { topic } = await searchParams;
  const since = new Date(Date.now() - 30 * 864e5);
  const [cards, subs, tps, [rev]] = await Promise.all([
    db.select().from(flashcards).where(eq(flashcards.userId, user.id)).orderBy(asc(flashcards.dueAt)),
    db.select({ id: subjects.id, name: subjects.name }).from(subjects).where(eq(subjects.userId, user.id)),
    db.select({ id: topics.id, name: topics.name, subjectId: topics.subjectId }).from(topics).where(eq(topics.userId, user.id)).orderBy(asc(topics.position)),
    db
      .select({ n: count(), ok: sql<number>`count(*) filter (where ${flashcardReviews.rating} >= 2)::int` })
      .from(flashcardReviews)
      .where(and(eq(flashcardReviews.userId, user.id), gte(flashcardReviews.reviewedAt, since))),
  ]);
  const now = Date.now();
  const due = cards.filter((c) => c.dueAt.getTime() <= now).length;
  const learned = cards.filter((c) => c.state === "review").length;
  const mature = cards.filter((c) => c.state === "review" && c.intervalDays >= 21).length;
  const forgotten = cards.filter((c) => c.lapses > 0).length;
  const retention = rev.n ? Math.round((rev.ok / rev.n) * 100) : null;

  return (
    <div>
      <PageHeader title="כרטיסיות חכמות" description="חזרה מרווחת: כל כרטיסייה חוזרת בדיוק לפני שהיא נשכחת." icon={<Layers className="h-5 w-5" />} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 mb-5">
        <StatTile label="לחזרה היום" value={due} icon={<RotateCcw className="h-5 w-5" />} tone="accent" />
        <StatTile label="נלמדו" value={learned} hint={`${mature} בזיכרון ארוך טווח (21+ ימים)`} icon={<CheckCircle2 className="h-5 w-5" />} tone="success" />
        <StatTile label="נשכחו לפחות פעם אחת" value={forgotten} icon={<AlertCircle className="h-5 w-5" />} tone="warning" />
        <StatTile label="שימור (30 ימים)" value={retention === null ? "—" : `${retention}%`} hint={`${rev.n} חזרות`} icon={<Brain className="h-5 w-5" />} />
      </div>
      <FlashcardsClient
        aiReady={(await aiConfigured())}
        initialTopic={topic && tps.some((t) => t.id === topic) ? topic : undefined}
        subjects={subs}
        topics={tps}
        cards={cards.map((c) => ({
          id: c.id,
          front: c.front,
          back: c.back,
          subjectId: c.subjectId,
          topicId: c.topicId,
          difficulty: c.difficulty,
          imageUrl: c.imageUrl,
          state: c.state,
          intervalDays: c.intervalDays,
          dueAt: c.dueAt.toISOString(),
          lapses: c.lapses,
          source: c.source,
        }))}
      />
    </div>
  );
}
