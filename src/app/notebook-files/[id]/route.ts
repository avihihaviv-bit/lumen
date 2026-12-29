import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { notebookFiles } from "@/db/schema";
import { getCurrentUser } from "@/server/auth";
import { contentDisposition } from "@/lib/filename";
import { NOTEBOOK_FILE_TYPES } from "@/lib/notebooks";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An image or file from the user's own notebooks. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("נדרשת התחברות", { status: 401, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  if (!UUID.test(id)) return new Response("הקובץ לא נמצא", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const [f] = await db
    .select({ name: notebookFiles.name, type: notebookFiles.mediaType, data: notebookFiles.data })
    .from(notebookFiles)
    .where(and(eq(notebookFiles.id, id), eq(notebookFiles.userId, user.id)));
  if (!f) return new Response("הקובץ לא נמצא", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const download = new URL(req.url).searchParams.get("download") === "1" || !NOTEBOOK_FILE_TYPES[f.type]?.inline;
  return new Response(new Uint8Array(f.data), {
    headers: {
      "Content-Type": NOTEBOOK_FILE_TYPES[f.type] ? f.type : "application/octet-stream",
      "Content-Disposition": contentDisposition(download ? "attachment" : "inline", f.name),
      "X-Content-Type-Options": "nosniff",
      // Chrome's PDF viewer does not run in a sandboxed document; every other type is locked down.
      ...(f.type === "application/pdf" ? {} : { "Content-Security-Policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox" }),
      // A file id never changes content.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
