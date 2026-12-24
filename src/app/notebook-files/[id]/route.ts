import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { notebookFiles } from "@/db/schema";
import { getCurrentUser } from "@/server/auth";
import { NOTEBOOK_FILE_TYPES } from "@/lib/notebooks";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An image or file from the user's own notebooks. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!UUID.test(id)) return new Response("Not found", { status: 404 });
  const [f] = await db
    .select({ name: notebookFiles.name, type: notebookFiles.mediaType, data: notebookFiles.data })
    .from(notebookFiles)
    .where(and(eq(notebookFiles.id, id), eq(notebookFiles.userId, user.id)));
  if (!f) return new Response("Not found", { status: 404 });
  const download = new URL(req.url).searchParams.get("download") === "1" || !NOTEBOOK_FILE_TYPES[f.type]?.inline;
  const ascii = f.name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");
  return new Response(new Uint8Array(f.data), {
    headers: {
      "Content-Type": NOTEBOOK_FILE_TYPES[f.type] ? f.type : "application/octet-stream",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      "X-Content-Type-Options": "nosniff",
      // Chrome's PDF viewer does not run in a sandboxed document; every other type is locked down.
      ...(f.type === "application/pdf" ? {} : { "Content-Security-Policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox" }),
      // A file id never changes content.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
