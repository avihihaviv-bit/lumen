import { getCurrentUser } from "@/server/auth";
import { loadLesson } from "@/server/lessons";
import { renderLessonPage } from "@/lib/lessons/render";

/** Serves a lesson deck as a full HTML page: a built-in lesson or test, or one of the user's own AI lessons (\"<id>-test\" = its test). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const lesson = await loadLesson(user.id, id);
  if (!lesson) return new Response("Not found", { status: 404 });
  const download = new URL(req.url).searchParams.get("download") === "1";
  const headers: Record<string, string> = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" };
  if (download) headers["Content-Disposition"] = `attachment; filename="lesson-${encodeURIComponent(lesson.id)}.html"; filename*=UTF-8''${encodeURIComponent(lesson.title)}.html`;
  return new Response(renderLessonPage(lesson), { headers });
}
