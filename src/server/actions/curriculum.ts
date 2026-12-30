"use server";
import { z } from "zod";
import { and, eq, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { subjects, topics } from "@/db/schema";
import { authedAction, uuid } from "../action";
import { assertSubject, assertTopic } from "../ownership";
import { editTodayPlan } from "../services/plan";

const kind = z.enum(["math", "english", "history", "biology", "physics", "chemistry", "language", "literature", "other"]);
const subjectInput = z.object({
  name: z.string().trim().min(1, "נא להזין שם").max(80),
  kind: kind.default("other"),
  color: z.string().max(20).default("indigo"),
  difficulty: z.number().int().min(1).max(5).default(3),
});

export const createSubject = authedAction(subjectInput, async (input, userId) => {
  const [s] = await db.insert(subjects).values({ ...input, userId }).returning();
  revalidatePath("/subjects");
  return s;
});

export const updateSubject = authedAction(subjectInput.extend({ id: uuid }), async ({ id, ...input }, userId) => {
  await assertSubject(userId, id);
  await db.update(subjects).set(input).where(and(eq(subjects.id, id), eq(subjects.userId, userId)));
  revalidatePath("/subjects");
});

export const deleteSubject = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  // The client navigates to /subjects; no revalidation to avoid re-rendering the deleted page.
  await db.delete(subjects).where(and(eq(subjects.id, id), eq(subjects.userId, userId)));
  await editTodayPlan(userId, (i) => (i.subjectId === id && !i.done ? null : i));
});

const topicInput = z.object({
  subjectId: uuid,
  name: z.string().trim().min(1, "נא להזין שם").max(120),
  description: z.string().max(2000).default(""),
  difficulty: z.number().int().min(1).max(5).default(3),
});

export const createTopics = authedAction(
  z.object({ subjectId: uuid, names: z.array(z.string().trim().min(1).max(120)).min(1).max(50), difficulty: z.number().int().min(1).max(5).default(3) }),
  async ({ subjectId, names, difficulty }, userId) => {
    await assertSubject(userId, subjectId);
    const [{ m }] = await db.select({ m: max(topics.position) }).from(topics).where(eq(topics.subjectId, subjectId));
    const start = (m ?? -1) + 1;
    const rows = await db
      .insert(topics)
      .values(names.map((name, i) => ({ userId, subjectId, name, difficulty, position: start + i })))
      .returning();
    revalidatePath(`/subjects/${subjectId}`);
    return rows;
  },
);

export const updateTopic = authedAction(topicInput.extend({ id: uuid }), async ({ id, subjectId, ...input }, userId) => {
  await assertTopic(userId, id);
  await assertSubject(userId, subjectId);
  await db.update(topics).set({ ...input, subjectId }).where(and(eq(topics.id, id), eq(topics.userId, userId)));
  revalidatePath(`/subjects/${subjectId}`);
});

export const deleteTopic = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  const t = await assertTopic(userId, id);
  await db.delete(topics).where(and(eq(topics.id, id), eq(topics.userId, userId)));
  await editTodayPlan(userId, (i) => (i.topicId === id && !i.done ? null : i));
  revalidatePath(`/subjects/${t?.subjectId}`);
});
