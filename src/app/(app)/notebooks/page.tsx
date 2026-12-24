import { asc, count, desc, eq } from "drizzle-orm";
import { NotebookPen } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { notebookPages, notebooks, subjects } from "@/db/schema";
import { PageHeader } from "@/components/ui/misc";
import { Shelf } from "@/components/notebooks/shelf";

export const metadata = { title: "מחברות" };

export default async function NotebooksPage() {
  const user = await requireUser();
  const [list, pageCounts, subs] = await Promise.all([
    db.select().from(notebooks).where(eq(notebooks.userId, user.id)).orderBy(desc(notebooks.updatedAt)),
    db.select({ id: notebookPages.notebookId, n: count() }).from(notebookPages).where(eq(notebookPages.userId, user.id)).groupBy(notebookPages.notebookId),
    db.select({ id: subjects.id, name: subjects.name, color: subjects.color }).from(subjects).where(eq(subjects.userId, user.id)).orderBy(asc(subjects.createdAt)),
  ]);
  const pagesOf = new Map(pageCounts.map((p) => [p.id, Number(p.n)]));
  return (
    <div>
      <PageHeader title="מחברות" description="מחברת לכל מקצוע: בוחרים צבע, השם של המקצוע על הכריכה — וכותבים. הכול נשמר לבד." icon={<NotebookPen className="h-5 w-5" />} />
      <Shelf
        subjects={subs}
        notebooks={list.map((n) => ({ id: n.id, title: n.title, subtitle: n.subtitle, color: n.color, emoji: n.emoji, pages: pagesOf.get(n.id) ?? 0, updatedAt: n.updatedAt.toISOString() }))}
      />
    </div>
  );
}
