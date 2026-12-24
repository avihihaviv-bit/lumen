import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { materials } from "@/db/schema";
import { getCurrentUser } from "@/server/auth";
import { builtinLesson } from "@/lib/lessons/builtin";
import { renderLessonPage } from "@/lib/lessons/render";
import { baseLessonId, type Lesson } from "@/lib/lessons/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Serves a lesson deck as a full HTML page: a built-in lesson or test, or one of the user's own AI lessons (\"<id>-test\" = its test). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  let lesson: Lesson | null = builtinLesson(id);
  const base = baseLessonId(id);
  if (!lesson && UUID.test(base)) {
    const [m] = await db.select({ data: materials.data }).from(materials).where(and(eq(materials.id, base), eq(materials.userId, user.id))).limit(1);
    if (base === id && m?.data.deck) lesson = { ...m.data.deck, id };
    if (base !== id && m?.data.test) lesson = { ...m.data.test, id, exam: true };
  }
  if (!lesson) return new Response("Not found", { status: 404 });
  const download = new URL(req.url).searchParams.get("download") === "1";
  const headers: Record<string, string> = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" };
  if (download) headers["Content-Disposition"] = `attachment; filename="lesson-${encodeURIComponent(lesson.id)}.html"; filename*=UTF-8''${encodeURIComponent(lesson.title)}.html`;
  return new Response(renderLessonPage(lesson), { headers });
}
