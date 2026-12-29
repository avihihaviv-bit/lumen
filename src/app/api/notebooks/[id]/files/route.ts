import { and, eq, lt, notExists, sql, sum } from "drizzle-orm";
import { db } from "@/db";
import { notebookFiles, notebookPages, notebooks } from "@/db/schema";
import { wellFormed } from "@/lib/filename";
import { getCurrentUser } from "@/server/auth";
import { NOTEBOOK_FILE_MAX, NOTEBOOK_QUOTA, fileUrl, formatSize, notebookFileType } from "@/lib/notebooks";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (error: string, status = 400) => Response.json({ error }, { status });

/** Files taken off every page still held their place. A day is kept for undo and for changes that are not saved yet. */
async function dropUnusedFiles(userId: string) {
  await db.delete(notebookFiles).where(
    and(
      eq(notebookFiles.userId, userId),
      lt(notebookFiles.createdAt, new Date(Date.now() - 864e5)),
      notExists(
        db
          .select({ id: notebookPages.id })
          .from(notebookPages)
          .where(and(eq(notebookPages.userId, userId), sql`position(${notebookFiles.id}::text in ${notebookPages.content}) > 0`)),
      ),
    ),
  );
}

/** Upload of one image or file to a notebook (multipart field "file"). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return fail("נדרשת התחברות", 401);
  if (!UUID.test(id)) return fail("המחברת לא נמצאה", 404);
  const [n] = await db.select({ id: notebooks.id }).from(notebooks).where(and(eq(notebooks.id, id), eq(notebooks.userId, user.id)));
  if (!n) return fail("המחברת לא נמצאה", 404);

  const tooBig = (size: number) => fail(`הקובץ גדול מדי (${formatSize(size)}). אפשר עד ${formatSize(NOTEBOOK_FILE_MAX)}.`, 413);
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > NOTEBOOK_FILE_MAX + 20_000) return tooBig(length);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form) return fail("הקובץ לא הגיע שלם. נסו שוב.");
  if (!(file instanceof File)) return fail("לא נבחר קובץ");
  const type = notebookFileType(file);
  if (!type) return fail("סוג הקובץ הזה לא נתמך. אפשר תמונות, PDF, Word, PowerPoint, Excel, טקסט, שמע ו-ZIP.");
  if (file.size === 0) return fail("הקובץ ריק");
  if (file.size > NOTEBOOK_FILE_MAX) return tooBig(file.size);
  const full = async () => {
    const [{ used }] = await db.select({ used: sum(notebookFiles.size) }).from(notebookFiles).where(eq(notebookFiles.userId, user.id));
    return Number(used ?? 0) + file.size > NOTEBOOK_QUOTA;
  };
  if (await full()) await dropUnusedFiles(user.id);
  if (await full()) return fail(`נגמר המקום לקבצים במחברות (${formatSize(NOTEBOOK_QUOTA)}). מחקו קבצים ישנים או מחברות שלא צריך.`, 413);

  const name = wellFormed((file.name || "קובץ").replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 160));
  const data = Buffer.from(await file.arrayBuffer());
  const [row] = await db.insert(notebookFiles).values({ userId: user.id, notebookId: id, name, mediaType: type, size: file.size, data }).returning({ id: notebookFiles.id });
  return Response.json({ id: row.id, url: fileUrl(row.id), name, size: file.size, type });
}
