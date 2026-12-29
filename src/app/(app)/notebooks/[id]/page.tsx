import { and, asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { notebookPages, notebooks, subjects } from "@/db/schema";
import { NotebookEditor } from "@/components/notebooks/editor";
import { NOTEBOOK_COLORS, PAPERS, type NotebookColor, type Paper } from "@/lib/notebooks";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  if (!UUID.test(id)) return { title: "מחברת" };
  const [n] = await db.select({ title: notebooks.title }).from(notebooks).where(and(eq(notebooks.id, id), eq(notebooks.userId, user.id)));
  return { title: n ? `מחברת · ${n.title}` : "מחברת" };
}

export default async function NotebookPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ p?: string }> }) {
  const { id } = await params;
  const { p: startPage } = await searchParams;
  const user = await requireUser();
  if (!UUID.test(id)) notFound();
  const [n] = await db.select().from(notebooks).where(and(eq(notebooks.id, id), eq(notebooks.userId, user.id)));
  if (!n) notFound();
  const [found, subs] = await Promise.all([
    db.select().from(notebookPages).where(eq(notebookPages.notebookId, id)).orderBy(asc(notebookPages.position), asc(notebookPages.createdAt)),
    db.select({ id: subjects.id, name: subjects.name, color: subjects.color }).from(subjects).where(eq(subjects.userId, user.id)).orderBy(asc(subjects.createdAt)),
  ]);
  const pages = found.length ? found : await db.insert(notebookPages).values({ userId: user.id, notebookId: id }).returning();
  return (
    <NotebookEditor
      id={n.id}
      startPage={startPage}
      googleClientId={process.env.GOOGLE_CLIENT_ID?.trim() || null}
      subjects={subs}
      cover={{
        title: n.title,
        subtitle: n.subtitle,
        color: (n.color in NOTEBOOK_COLORS ? n.color : "indigo") as NotebookColor,
        emoji: n.emoji,
        paper: (n.paper in PAPERS ? n.paper : "lines") as Paper,
        subjectId: n.subjectId,
      }}
      pages={pages.map((p) => ({ id: p.id, title: p.title, content: p.content, updatedAt: p.updatedAt.toISOString() }))}
    />
  );
}
