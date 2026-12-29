import { getCurrentUser } from "@/server/auth";
import { loadLesson } from "@/server/lessons";
import { lessonSheet, renderPracticePage, renderSheetPage } from "@/lib/lessons/sheet";

/** The tips-and-mistakes sheet of a lesson, or its practice sheet with the answers at the end, as a printable page. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("נדרשת התחברות", { status: 401, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const lesson = await loadLesson(user.id, id.replace(/-test$/, ""));
  if (!lesson) return new Response("השיעור לא נמצא", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const theme = new URL(req.url).searchParams.get("theme") === "dark" ? "dark" : "light";
  return new Response(lesson.practice ? renderPracticePage(lesson, theme) : renderSheetPage(lessonSheet(lesson), theme), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'self'" },
  });
}
