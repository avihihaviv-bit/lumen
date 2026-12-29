import { getCurrentUser } from "@/server/auth";
import { contentDisposition } from "@/lib/filename";
import { loadLesson } from "@/server/lessons";
import { renderLessonPage } from "@/lib/lessons/render";

/** Serves a lesson deck as a full HTML page: a built-in lesson or test, or one of the user's own AI lessons (\"<id>-test\" = its test). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("נדרשת התחברות", { status: 401, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const lesson = await loadLesson(user.id, id);
  if (!lesson) return new Response("השיעור לא נמצא", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const download = new URL(req.url).searchParams.get("download") === "1";
  const headers: Record<string, string> = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" };
  if (download) headers["Content-Disposition"] = contentDisposition("attachment", `${lesson.title}.html`);
  return new Response(renderLessonPage(lesson), { headers });
}
