import { and, asc, count, desc, eq, ilike, or } from "drizzle-orm";
import { NotebookPen } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { notebookPages, notebooks, subjects } from "@/db/schema";
import { PageHeader } from "@/components/ui/misc";
import { Shelf } from "@/components/notebooks/shelf";
import { contentToText } from "@/lib/notebook-content";

export const metadata = { title: "מחברות" };

/** A short piece of the text around the first match. */
function snippet(text: string, q: string) {
  const k = text.toLowerCase().indexOf(q.toLowerCase());
  if (k < 0) return text.slice(0, 120);
  const from = Math.max(0, k - 50);
  return (from > 0 ? "…" : "") + text.slice(from, k + q.length + 70).replace(/\s+/g, " ") + (k + q.length + 70 < text.length ? "…" : "");
}

export default async function NotebooksPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const hits = q
    ? await db
        .select({ notebookId: notebookPages.notebookId, pageId: notebookPages.id, title: notebookPages.title, content: notebookPages.content, notebook: notebooks.title, color: notebooks.color, position: notebookPages.position })
        .from(notebookPages)
        .innerJoin(notebooks, eq(notebooks.id, notebookPages.notebookId))
        .where(and(eq(notebookPages.userId, user.id), or(ilike(notebookPages.title, like), ilike(notebookPages.content, like), ilike(notebooks.title, like))))
        .orderBy(desc(notebookPages.updatedAt))
        .limit(30)
    : null;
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
        query={q}
        results={hits
          ?.map((h) => ({ ...h, text: contentToText(h.content) }))
          // The search runs on the stored HTML; keep only pages whose text (not markup) matches.
          .filter((h) => [h.text, h.title, h.notebook].some((t) => t.toLowerCase().includes(q.toLowerCase())))
          .map((h) => ({ notebookId: h.notebookId, pageId: h.pageId, notebook: h.notebook, color: h.color, title: h.title.trim() || `דף ${h.position + 1}`, snippet: snippet(h.text, q) }))}
        subjects={subs}
        notebooks={list.map((n) => ({ id: n.id, title: n.title, subtitle: n.subtitle, color: n.color, emoji: n.emoji, pages: pagesOf.get(n.id) ?? 0, updatedAt: n.updatedAt.toISOString() }))}
      />
    </div>
  );
}
