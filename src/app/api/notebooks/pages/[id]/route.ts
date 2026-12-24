import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { notebookPages, notebooks } from "@/db/schema";
import { getCurrentUser } from "@/server/auth";
import { PAGE_MAX } from "@/lib/notebooks";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const Body = z.object({ title: z.string().max(120), content: z.string().max(PAGE_MAX) });

/**
 * Saves a page. Same as the savePage action, but callable with fetch({ keepalive: true }),
 * so a save started while leaving the page or closing the app still reaches the server.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "נדרשת התחברות" }, { status: 401 });
  if (!UUID.test(id)) return Response.json({ error: "הדף לא נמצא" }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "הדף ארוך מדי — פתחו דף חדש" }, { status: 400 });
  const now = new Date();
  const [p] = await db
    .update(notebookPages)
    .set({ ...parsed.data, updatedAt: now })
    .where(and(eq(notebookPages.id, id), eq(notebookPages.userId, user.id)))
    .returning({ notebookId: notebookPages.notebookId });
  if (!p) return Response.json({ error: "הדף לא נמצא" }, { status: 404 });
  await db.update(notebooks).set({ updatedAt: now }).where(eq(notebooks.id, p.notebookId));
  return Response.json({ savedAt: now.toISOString() });
}
