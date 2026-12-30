import { count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { notebookPages, notebooks } from "@/db/schema";
import { getCurrentUser } from "@/server/auth";

/** The notebooks and when each was changed, so the device can keep its copies up to date. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "נדרשת התחברות" }, { status: 401 });
  const [list, counts] = await Promise.all([
    db.select().from(notebooks).where(eq(notebooks.userId, user.id)).orderBy(desc(notebooks.updatedAt)),
    db.select({ id: notebookPages.notebookId, n: count() }).from(notebookPages).where(eq(notebookPages.userId, user.id)).groupBy(notebookPages.notebookId),
  ]);
  const n = new Map(counts.map((c) => [c.id, Number(c.n)]));
  return Response.json(
    {
      uid: user.id,
      books: list.map((b) => ({ id: b.id, stamp: `${b.updatedAt.toISOString()}/${n.get(b.id) ?? 0}`, cover: { title: b.title, subtitle: b.subtitle, color: b.color, emoji: b.emoji, paper: b.paper, subjectId: b.subjectId } })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
