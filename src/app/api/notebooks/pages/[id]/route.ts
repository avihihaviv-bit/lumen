import { and, eq, max } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { notebookPages, notebooks } from "@/db/schema";
import { getCurrentUser } from "@/server/auth";
import { awardWriting } from "@/server/services/xp";
import { countWords } from "@/lib/notebook-content";
import { PAGE_MAX } from "@/lib/notebooks";
import { decideSave, remember } from "@/lib/notebook-save";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const Body = z.object({
  title: z.string(),
  content: z.string(),
  /** When the copy being edited was saved, by which tab this is sent, and the order of this change in that tab. */
  base: z.iso.datetime().optional(),
  tab: z.string().max(64).optional(),
  seq: z.number().int().positive().optional(),
  /** Sent while the notebook is closed: nobody is looking at this page. */
  background: z.boolean().optional(),
  /** A page that was added without a connection: the notebook to add it to. */
  create: z.string().regex(UUID).optional(),
});
const fail = (status: number, error: string) => Response.json({ error }, { status });

/**
 * Saves a page. Callable with fetch({ keepalive: true }), so a save started while leaving the page or closing
 * the app still reaches the server. With bad internet the same change can arrive twice, or after a newer one: see decideSave.
 * If the page was changed on another device since this copy was loaded, both versions are kept.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return fail(401, "נדרשת התחברות");
  if (!UUID.test(id)) return fail(404, "הדף לא נמצא");
  // Cut on the way: the same change is sent again.
  const raw = await req.json().catch(() => null);
  if (!raw) return fail(503, "השמירה לא הגיעה שלמה. נסו שוב.");
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return fail(400, "השמירה לא הגיעה שלמה. נסו שוב.");
  const { base, tab, content, seq, background, create } = parsed.data;
  if (content.length > PAGE_MAX) return fail(400, "הדף ארוך מדי — פתחו דף חדש");
  const title = parsed.data.title.slice(0, 120);
  const now = new Date();
  const saved = await db.transaction(async (tx) => {
    const addPage = async (notebookId: string, v: { id?: string; title: string; content: string; savedBy?: string | null; seen?: Record<string, number> }) => {
      const [{ last }] = await tx.select({ last: max(notebookPages.position) }).from(notebookPages).where(eq(notebookPages.notebookId, notebookId));
      const [p] = await tx.insert(notebookPages).values({ userId: user.id, notebookId, position: (last ?? -1) + 1, updatedAt: now, ...v }).onConflictDoNothing().returning();
      return p;
    };
    const [old] = await tx.select().from(notebookPages).where(and(eq(notebookPages.id, id), eq(notebookPages.userId, user.id))).for("update");
    if (!old) {
      if (!create) return null;
      const [n] = await tx.select({ id: notebooks.id }).from(notebooks).where(and(eq(notebooks.id, create), eq(notebooks.userId, user.id))).for("update");
      if (!n || !(await addPage(n.id, { id, title, content, savedBy: tab ?? null, seen: remember({}, tab, seq) }))) return null;
      await tx.update(notebooks).set({ updatedAt: now }).where(eq(notebooks.id, n.id));
      return { savedAt: now.toISOString(), before: "" };
    }
    const what = decideSave(old, { title, content, base, tab, seq, background });
    if (what === "had") return { savedAt: (old.savedBy === (tab ?? null) || !base ? old.updatedAt : new Date(base)).toISOString() };
    let other: { id: string; title: string; content: string; updatedAt: string } | undefined;
    if (what === "keep-both" || what === "add-copy") {
      const v = what === "keep-both" ? { title: `${old.title.slice(0, 100)} (גרסה ממכשיר אחר)`.trim(), content: old.content } : { title: `${title.slice(0, 95)} (נכתב בלי אינטרנט)`.trim(), content };
      const copy = await addPage(old.notebookId, v);
      other = { id: copy.id, title: copy.title, content: copy.content, updatedAt: copy.updatedAt.toISOString() };
    }
    const seen = remember(old.seen, tab, seq);
    // The page itself stays as it is: the change was added beside it.
    if (what === "add-copy") await tx.update(notebookPages).set({ seen }).where(eq(notebookPages.id, id));
    else await tx.update(notebookPages).set({ title, content, updatedAt: now, savedBy: tab ?? null, seen }).where(eq(notebookPages.id, id));
    await tx.update(notebooks).set({ updatedAt: now }).where(eq(notebooks.id, old.notebookId));
    return { savedAt: now.toISOString(), other, before: what === "add-copy" ? undefined : old.content };
  });
  if (!saved) return fail(404, "הדף לא נמצא");
  const { before, ...answer } = { before: undefined as string | undefined, ...saved };
  // The page is saved already: a problem with the points must not look like a failed save.
  const xp = before === undefined ? 0 : await awardWriting(user.id, user.prefs.timezone, id, countWords(before), countWords(content)).catch((e) => (console.error("[notebook xp]", e), 0));
  return Response.json({ ...answer, xp });
}
