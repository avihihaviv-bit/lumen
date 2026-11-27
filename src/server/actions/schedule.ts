"use server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { exams, studySessions, tasks, timetableSlots } from "@/db/schema";
import { authedAction, hhmm, isoDate, optionalUuid, uuid, UserFacingError } from "../action";
import { assertSubject, assertTopic, ownedTopicIds } from "../ownership";
import { timeToMinutes } from "@/lib/dates";
import { awardStudyXp } from "../services/study";

// ── Timetable ─────────────────────────────────────────
const slotInput = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: hhmm,
    endTime: hhmm,
    title: z.string().trim().min(1, "נא להזין כותרת").max(80),
    subjectId: optionalUuid,
    kind: z.enum(["school", "study", "commitment"]).default("school"),
    location: z.string().max(80).default(""),
  })
  .refine((s) => timeToMinutes(s.endTime) > timeToMinutes(s.startTime), { message: "שעת הסיום חייבת להיות אחרי שעת ההתחלה", path: ["endTime"] });

export const createSlot = authedAction(slotInput, async (input, userId) => {
  await assertSubject(userId, input.subjectId);
  await db.insert(timetableSlots).values({ ...input, userId });
  revalidatePath("/schedule");
});
export const updateSlot = authedAction(z.object({ id: uuid, data: slotInput }), async ({ id, data }, userId) => {
  await assertSubject(userId, data.subjectId);
  await db.update(timetableSlots).set(data).where(and(eq(timetableSlots.id, id), eq(timetableSlots.userId, userId)));
  revalidatePath("/schedule");
});
export const deleteSlot = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  await db.delete(timetableSlots).where(and(eq(timetableSlots.id, id), eq(timetableSlots.userId, userId)));
  revalidatePath("/schedule");
});

// ── Exams ─────────────────────────────────────────
const examInput = z.object({
  title: z.string().trim().min(1, "נא להזין שם למבחן").max(120),
  date: isoDate,
  subjectId: optionalUuid,
  topicIds: z.array(uuid).max(100).default([]),
  notes: z.string().max(2000).default(""),
  targetScore: z.number().int().min(0).max(100).nullish(),
});

export const createExam = authedAction(examInput, async (input, userId) => {
  await assertSubject(userId, input.subjectId);
  const topicIds = await ownedTopicIds(userId, input.topicIds);
  await db.insert(exams).values({ ...input, topicIds, userId });
  revalidatePath("/schedule");
  revalidatePath("/dashboard");
});
export const updateExam = authedAction(examInput.extend({ id: uuid, resultScore: z.number().int().min(0).max(100).nullish() }), async ({ id, ...input }, userId) => {
  await assertSubject(userId, input.subjectId);
  const topicIds = await ownedTopicIds(userId, input.topicIds);
  await db.update(exams).set({ ...input, topicIds }).where(and(eq(exams.id, id), eq(exams.userId, userId)));
  revalidatePath("/schedule");
});
export const deleteExam = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  await db.delete(exams).where(and(eq(exams.id, id), eq(exams.userId, userId)));
  revalidatePath("/schedule");
});

// ── Tasks ─────────────────────────────────────────
const taskInput = z.object({
  title: z.string().trim().min(1, "נא להזין משימה").max(200),
  kind: z.enum(["homework", "project", "study", "review", "other"]).default("other"),
  subjectId: optionalUuid,
  topicId: optionalUuid,
  dueDate: isoDate.nullish().or(z.literal("").transform(() => null)),
  priority: z.number().int().min(1).max(3).default(2),
  size: z.enum(["big", "medium", "small"]).default("medium"),
  estimatedMinutes: z.number().int().min(5).max(600).default(30),
});

export const createTask = authedAction(taskInput, async (input, userId) => {
  await assertSubject(userId, input.subjectId);
  await assertTopic(userId, input.topicId);
  const [t] = await db.insert(tasks).values({ ...input, userId }).returning();
  revalidatePath("/schedule");
  revalidatePath("/dashboard");
  return t;
});
export const updateTask = authedAction(taskInput.extend({ id: uuid }), async ({ id, ...input }, userId) => {
  await assertSubject(userId, input.subjectId);
  await assertTopic(userId, input.topicId);
  await db.update(tasks).set(input).where(and(eq(tasks.id, id), eq(tasks.userId, userId)));
  revalidatePath("/schedule");
});
export const toggleTask = authedAction(z.object({ id: uuid, done: z.boolean() }), async ({ id, done }, userId) => {
  await db.update(tasks).set({ completedAt: done ? new Date() : null }).where(and(eq(tasks.id, id), eq(tasks.userId, userId)));
  revalidatePath("/schedule");
  revalidatePath("/dashboard");
});
export const deleteTask = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  await db.delete(tasks).where(and(eq(tasks.id, id), eq(tasks.userId, userId)));
  revalidatePath("/schedule");
});

// ── Study sessions ─────────────────────────────────────────
export const logStudySession = authedAction(
  z.object({
    subjectId: optionalUuid,
    topicId: optionalUuid,
    method: z.string().max(40).default("general"),
    durationMinutes: z.number().int().min(1).max(600),
    focusRating: z.number().int().min(1).max(5).nullish(),
    notes: z.string().max(2000).default(""),
  }),
  async (input, userId) => {
    const topic = await assertTopic(userId, input.topicId);
    const subjectId = input.subjectId ?? topic?.subjectId ?? null;
    await assertSubject(userId, subjectId);
    const [s] = await db.insert(studySessions).values({ ...input, subjectId, userId }).returning();
    const xp = await awardStudyXp(userId, s.id, input.durationMinutes);
    return { xp };
  },
);

export const deleteStudySession = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  const r = await db.delete(studySessions).where(and(eq(studySessions.id, id), eq(studySessions.userId, userId))).returning();
  if (!r.length) throw new UserFacingError("המפגש לא נמצא");
  revalidatePath("/analytics");
});
