import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { materials } from "@/db/schema";
import { builtinLesson } from "@/lib/lessons/builtin";
import { baseLessonId, type Lesson } from "@/lib/lessons/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A built-in lesson or test, or one of the user's own AI lessons ("<id>-test" = its test, "<id>-practice" = its practice sheet). */
export async function loadLesson(userId: string, id: string): Promise<Lesson | null> {
  const b = builtinLesson(id);
  if (b) return b;
  const base = baseLessonId(id);
  if (!UUID.test(base)) return null;
  const [m] = await db.select({ data: materials.data }).from(materials).where(and(eq(materials.id, base), eq(materials.userId, userId))).limit(1);
  if (base === id && m?.data.deck) return { ...m.data.deck, id };
  if (id.endsWith("-practice")) return m?.data.practice ? { ...m.data.practice, id, practice: true } : null;
  if (base !== id && m?.data.test) return { ...m.data.test, id, exam: true };
  return null;
}
