import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { subjects, topics } from "@/db/schema";
import { UserFacingError } from "./action";

export async function assertSubject(userId: string, subjectId: string | null | undefined) {
  if (!subjectId) return null;
  const [s] = await db.select().from(subjects).where(and(eq(subjects.id, subjectId), eq(subjects.userId, userId))).limit(1);
  if (!s) throw new UserFacingError("המקצוע לא נמצא");
  return s;
}

export async function assertTopic(userId: string, topicId: string | null | undefined) {
  if (!topicId) return null;
  const [t] = await db.select().from(topics).where(and(eq(topics.id, topicId), eq(topics.userId, userId))).limit(1);
  if (!t) throw new UserFacingError("הנושא לא נמצא");
  return t;
}

/** Filters a list of topic ids down to the ones owned by the user. */
export async function ownedTopicIds(userId: string, ids: string[]) {
  if (!ids.length) return [];
  const rows = await db
    .select({ id: topics.id })
    .from(topics)
    .where(and(eq(topics.userId, userId), inArray(topics.id, ids)));
  return rows.map((r) => r.id);
}
