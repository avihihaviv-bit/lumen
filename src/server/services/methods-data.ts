import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { materials, subjects, topics } from "@/db/schema";

export async function topicOptions(userId: string) {
  return db
    .select({ id: topics.id, name: topics.name, subjectName: subjects.name, subjectId: topics.subjectId })
    .from(topics)
    .innerJoin(subjects, eq(subjects.id, topics.subjectId))
    .where(eq(topics.userId, userId))
    .orderBy(asc(subjects.name), asc(topics.position));
}

export async function topicMaterials(userId: string, topicId: string) {
  return db
    .select({ id: materials.id, title: materials.title, content: materials.content })
    .from(materials)
    .where(and(eq(materials.userId, userId), eq(materials.topicId, topicId)))
    .orderBy(desc(materials.updatedAt))
    .limit(10);
}
