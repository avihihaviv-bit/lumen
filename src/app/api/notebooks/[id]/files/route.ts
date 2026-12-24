import { and, eq, sum } from "drizzle-orm";
import { db } from "@/db";
import { notebookFiles, notebooks } from "@/db/schema";
import { getCurrentUser } from "@/server/auth";
import { NOTEBOOK_FILE_MAX, NOTEBOOK_FILE_TYPES, NOTEBOOK_QUOTA, fileUrl, formatSize } from "@/lib/notebooks";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (error: string, status = 400) => Response.json({ error }, { status });

/** Upload of one image or file to a notebook (multipart field "file"). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return fail("נדרשת התחברות", 401);
  if (!UUID.test(id)) return fail("המחברת לא נמצאה", 404);
  const [n] = await db.select({ id: notebooks.id }).from(notebooks).where(and(eq(notebooks.id, id), eq(notebooks.userId, user.id)));
  if (!n) return fail("המחברת לא נמצאה", 404);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return fail("לא נבחר קובץ");
  const type = file.type || "application/octet-stream";
  if (!NOTEBOOK_FILE_TYPES[type]) return fail("סוג הקובץ הזה לא נתמך. אפשר תמונות, PDF, Word, PowerPoint, Excel, טקסט, שמע ו-ZIP.");
  if (file.size === 0) return fail("הקובץ ריק");
  if (file.size > NOTEBOOK_FILE_MAX) return fail(`הקובץ גדול מדי (${formatSize(file.size)}). אפשר עד ${formatSize(NOTEBOOK_FILE_MAX)}.`);
  const [{ used }] = await db.select({ used: sum(notebookFiles.size) }).from(notebookFiles).where(eq(notebookFiles.userId, user.id));
  if (Number(used ?? 0) + file.size > NOTEBOOK_QUOTA) return fail(`נגמר המקום לקבצים במחברות (${formatSize(NOTEBOOK_QUOTA)}). מחקו קבצים ישנים או מחברות שלא צריך.`, 413);

  const name = (file.name || "קובץ").replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 160);
  const data = Buffer.from(await file.arrayBuffer());
  const [row] = await db.insert(notebookFiles).values({ userId: user.id, notebookId: id, name, mediaType: type, size: file.size, data }).returning({ id: notebookFiles.id });
  return Response.json({ id: row.id, url: fileUrl(row.id), name, size: file.size, type });
}
