import { and, eq, max } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { notebookPages, notebooks } from "@/db/schema";
import { getCurrentUser } from "@/server/auth";
import { PAGE_MAX } from "@/lib/notebooks";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const Body = z.object({
  title: z.string(),
  content: z.string(),
  /** When the copy being edited was saved, and by which tab this is sent. */
  base: z.iso.datetime().optional(),
  tab: z.string().max(64).optional(),
});

/**
 * Saves a page. Same as the savePage action, but callable with fetch({ keepalive: true }),
 * so a save started while leaving the page or closing the app still reaches the server.
 * If the page was changed on another device since this copy was loaded, that version is kept as a page of its own.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "נדרשת התחברות" }, { status: 401 });
  if (!UUID.test(id)) return Response.json({ error: "הדף לא נמצא" }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "השמירה לא הגיעה שלמה. נסו שוב." }, { status: 400 });
  const { base, tab, content } = parsed.data;
  if (content.length > PAGE_MAX) return Response.json({ error: "הדף ארוך מדי — פתחו דף חדש" }, { status: 400 });
  const title = parsed.data.title.slice(0, 120);
  const now = new Date();
  const saved = await db.transaction(async (tx) => {
    const [old] = await tx.select().from(notebookPages).where(and(eq(notebookPages.id, id), eq(notebookPages.userId, user.id))).for("update");
    if (!old) return null;
    let other: { id: string; title: string; content: string; updatedAt: string } | undefined;
    const elsewhere = base && old.updatedAt > new Date(base) && old.savedBy !== (tab ?? null);
    if (elsewhere && old.content.trim() && old.content !== content) {
      const [{ last }] = await tx.select({ last: max(notebookPages.position) }).from(notebookPages).where(eq(notebookPages.notebookId, old.notebookId));
      const [copy] = await tx
        .insert(notebookPages)
        .values({ userId: user.id, notebookId: old.notebookId, title: `${old.title.slice(0, 100)} (גרסה ממכשיר אחר)`.trim(), content: old.content, position: (last ?? 0) + 1 })
        .returning();
      other = { id: copy.id, title: copy.title, content: copy.content, updatedAt: copy.updatedAt.toISOString() };
    }
    await tx.update(notebookPages).set({ title, content, updatedAt: now, savedBy: tab ?? null }).where(eq(notebookPages.id, id));
    await tx.update(notebooks).set({ updatedAt: now }).where(eq(notebooks.id, old.notebookId));
    return { savedAt: now.toISOString(), other };
  });
  if (!saved) return Response.json({ error: "הדף לא נמצא" }, { status: 404 });
  return Response.json(saved);
}
