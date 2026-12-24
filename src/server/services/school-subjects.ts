import { eq } from "drizzle-orm";
import { db } from "@/db";
import { subjects } from "@/db/schema";
import { UserFacingError } from "../action";
import { sameSubject, schoolSubject } from "@/lib/school-subjects";

/** The student's subject with this school-subject name; added to their subjects if they don't have it yet. */
export async function ensureSchoolSubject(userId: string, name: string): Promise<string> {
  const preset = schoolSubject(name);
  if (!preset) throw new UserFacingError("מקצוע לא מוכר");
  const mine = await db.select({ id: subjects.id, name: subjects.name }).from(subjects).where(eq(subjects.userId, userId));
  const found = mine.find((s) => sameSubject(s.name, preset.name));
  if (found) return found.id;
  const [s] = await db.insert(subjects).values({ userId, name: preset.name, kind: preset.kind, color: preset.color }).returning({ id: subjects.id });
  return s.id;
}
