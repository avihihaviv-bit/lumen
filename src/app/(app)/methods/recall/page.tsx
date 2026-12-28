import { Suspense } from "react";
import { and, asc, eq, or } from "drizzle-orm";
import { Layers } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { flashcards } from "@/db/schema";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { topicOptions } from "@/server/services/methods-data";
import { RecallSession } from "@/components/methods/recall";
import { TopicPicker } from "@/components/methods/topic-picker";
import { aiConfigured } from "@/server/ai";

export const metadata = { title: "שליפה פעילה" };

export default async function RecallPage({ searchParams }: { searchParams: Promise<{ topic?: string; subject?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const topics = await topicOptions(user.id);
  const t = topics.find((x) => x.id === sp.topic) ?? null;
  const subjectId = t?.subjectId ?? (topics.some((x) => x.subjectId === sp.subject) ? sp.subject : undefined);
  const cards = t || subjectId
    ? await db
        .select({ id: flashcards.id, front: flashcards.front, back: flashcards.back })
        .from(flashcards)
        .where(and(eq(flashcards.userId, user.id), t ? or(eq(flashcards.topicId, t.id), and(eq(flashcards.subjectId, t.subjectId))) : eq(flashcards.subjectId, subjectId!)))
        .orderBy(asc(flashcards.dueAt))
        .limit(15)
    : [];
  return (
    <div className="max-w-2xl">
      <PageHeader title="שליפה פעילה" description="כותבים את התשובה מהזיכרון — ורק אז חושפים. זו הדרך היעילה ביותר לזכור." actions={<Suspense><TopicPicker topics={topics} /></Suspense>} />
      {!t && !subjectId ? (
        <div className="card">
          <EmptyState icon={<Layers className="h-6 w-6" />} title="בחרו נושא" description="השליפה מתבססת על הכרטיסיות של הנושא." />
        </div>
      ) : cards.length ? (
        <RecallSession key={t?.id ?? "x"} cards={cards} topicId={t?.id ?? null} />
      ) : (
        <div className="card">
          <EmptyState
            icon={<Layers className="h-6 w-6" />}
            title="אין כרטיסיות לנושא הזה"
            description={(await aiConfigured()) ? "צרו כרטיסיות (גם עם AI), או תרגלו שאלות שליפה פתוחות." : "צרו כרטיסיות לנושא, או נסו Blurting — שליפה חופשית של כל מה שזוכרים."}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <LinkButton href={`/flashcards?topic=${t?.id ?? ""}`}>יצירת כרטיסיות</LinkButton>
                {(await aiConfigured()) && t && (
                  <LinkButton href={`/practice/new?topic=${t.id}&difficulty=easy`} variant="outline">
                    שאלות שליפה
                  </LinkButton>
                )}
                <LinkButton href={`/methods/blurting${t ? `?topic=${t.id}` : ""}`} variant="ghost">
                  Blurting
                </LinkButton>
              </div>
            }
          />
        </div>
      )}
    </div>
  );
}
