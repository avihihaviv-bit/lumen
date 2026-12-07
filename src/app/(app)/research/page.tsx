import { and, desc, eq } from "drizzle-orm";
import { Search } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { materials, subjects, topics } from "@/db/schema";
import { PageHeader } from "@/components/ui/misc";
import { ResearchClient } from "@/components/research/research-client";
import { aiConfigured } from "@/server/ai";

export const metadata = { title: "מרכז מחקר" };
// Research runs web search + lesson generation and can take a few minutes.
export const maxDuration = 300;

export default async function ResearchPage() {
  const user = await requireUser();
  const [subs, tps, recent] = await Promise.all([
    db.select({ id: subjects.id, name: subjects.name }).from(subjects).where(eq(subjects.userId, user.id)),
    db.select({ id: topics.id, name: topics.name, subjectId: topics.subjectId }).from(topics).where(eq(topics.userId, user.id)),
    db.select({ id: materials.id, title: materials.title, createdAt: materials.createdAt }).from(materials).where(and(eq(materials.userId, user.id), eq(materials.origin, "research"))).orderBy(desc(materials.createdAt)).limit(10),
  ]);
  return (
    <div>
      <PageHeader title="מרכז המחקר" description="בקשה אחת → מחקר במקורות אמינים → שיעור מובנה, כרטיסיות ובוחן, שנשמרים בספרייה." icon={<Search className="h-5 w-5" />} />
      <ResearchClient subjects={subs} topics={tps} aiReady={(await aiConfigured())} recent={recent.map((r) => ({ id: r.id, title: r.title, createdAt: r.createdAt.toISOString() }))} />
    </div>
  );
}
