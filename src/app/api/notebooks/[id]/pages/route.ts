import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { notebookPages, notebooks } from "@/db/schema";
import { getCurrentUser } from "@/server/auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The notebook's pages as they are in the database now (the editor reloads them when it opens). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "נדרשת התחברות" }, { status: 401 });
  if (!UUID.test(id)) return Response.json({ error: "המחברת לא נמצאה" }, { status: 404 });
  const [n] = await db.select({ id: notebooks.id }).from(notebooks).where(and(eq(notebooks.id, id), eq(notebooks.userId, user.id)));
  if (!n) return Response.json({ error: "המחברת לא נמצאה" }, { status: 404 });
  const pages = await db
    .select({ id: notebookPages.id, title: notebookPages.title, content: notebookPages.content, updatedAt: notebookPages.updatedAt })
    .from(notebookPages)
    .where(eq(notebookPages.notebookId, id))
    .orderBy(asc(notebookPages.position), asc(notebookPages.createdAt));
  return Response.json({ pages: pages.map((p) => ({ ...p, updatedAt: p.updatedAt.toISOString() })) }, { headers: { "Cache-Control": "no-store" } });
}
