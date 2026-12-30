"use server";
import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { dailyPlans, exams, studySessions, tasks, timetableSlots } from "@/db/schema";
import { authedAction, hhmm, isoDate, optionalUuid, uuid, UserFacingError } from "../action";
import { assertSubject, assertTopic, ownedTopicIds } from "../ownership";
import { timeToMinutes } from "@/lib/dates";
import { awardStudyXp } from "../services/study";
import { editTodayPlan } from "../services/plan";

/** The dashboard shows the same exams, tasks and hours. */
function changed() {
  revalidatePath("/schedule");
  revalidatePath("/dashboard");
  revalidatePath("/coach");
}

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
  changed();
});
export const updateSlot = authedAction(z.object({ id: uuid, data: slotInput }), async ({ id, data }, userId) => {
  await assertSubject(userId, data.subjectId);
  const hit = await db.update(timetableSlots).set(data).where(and(eq(timetableSlots.id, id), eq(timetableSlots.userId, userId))).returning({ id: timetableSlots.id });
  if (!hit.length) throw new UserFacingError("השיעור הזה כבר נמחק. רעננו את העמוד.");
  changed();
});
export const deleteSlot = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  await db.delete(timetableSlots).where(and(eq(timetableSlots.id, id), eq(timetableSlots.userId, userId)));
  changed();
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
  changed();
});
export const updateExam = authedAction(examInput.extend({ id: uuid, resultScore: z.number().int().min(0).max(100).nullish() }), async ({ id, ...input }, userId) => {
  await assertSubject(userId, input.subjectId);
  const topicIds = await ownedTopicIds(userId, input.topicIds);
  const hit = await db.update(exams).set({ ...input, topicIds }).where(and(eq(exams.id, id), eq(exams.userId, userId))).returning({ id: exams.id });
  if (!hit.length) throw new UserFacingError("המבחן הזה כבר נמחק. רעננו את העמוד.");
  changed();
});
export const deleteExam = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  const [gone] = await db.delete(exams).where(and(eq(exams.id, id), eq(exams.userId, userId))).returning({ title: exams.title });
  if (gone) await editTodayPlan(userId, (i) => (i.kind === "exam_prep" && !i.done && i.title.endsWith(`: ${gone.title}`) ? null : i));
  changed();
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
  const topic = await assertTopic(userId, input.topicId);
  const [t] = await db.insert(tasks).values({ ...input, subjectId: topic?.subjectId ?? input.subjectId, userId }).returning();
  changed();
  return t;
});
export const updateTask = authedAction(taskInput.extend({ id: uuid }), async ({ id, ...input }, userId) => {
  await assertSubject(userId, input.subjectId);
  const topic = await assertTopic(userId, input.topicId);
  const hit = await db.update(tasks).set({ ...input, subjectId: topic?.subjectId ?? input.subjectId }).where(and(eq(tasks.id, id), eq(tasks.userId, userId))).returning({ id: tasks.id });
  if (!hit.length) throw new UserFacingError("המשימה הזו כבר נמחקה. רעננו את העמוד.");
  await editTodayPlan(userId, (i) => (i.taskId === id && i.title !== input.title ? { ...i, title: input.title } : i));
  changed();
});
export const toggleTask = authedAction(z.object({ id: uuid, done: z.boolean() }), async ({ id, done }, userId) => {
  await db.transaction(async (tx) => {
    // The plan first, as in togglePlanItem, so the two can't wait for each other.
    const [plan] = await tx.select().from(dailyPlans).where(eq(dailyPlans.userId, userId)).orderBy(desc(dailyPlans.date)).limit(1).for("update");
    const hit = await tx.update(tasks).set({ completedAt: done ? new Date() : null }).where(and(eq(tasks.id, id), eq(tasks.userId, userId))).returning({ id: tasks.id });
    if (!hit.length) throw new UserFacingError("המשימה הזו כבר נמחקה. רעננו את העמוד.");
    // The same task in the day's plan is done (or open again) too.
    if (plan?.items.some((i) => i.taskId === id && i.done !== done)) await tx.update(dailyPlans).set({ items: plan.items.map((i) => (i.taskId === id ? { ...i, done } : i)) }).where(eq(dailyPlans.id, plan.id));
  });
  changed();
});
export const deleteTask = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  await db.delete(tasks).where(and(eq(tasks.id, id), eq(tasks.userId, userId)));
  await editTodayPlan(userId, (i) => (i.taskId === id && !i.done ? null : i));
  changed();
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
    const subjectId = topic?.subjectId ?? input.subjectId ?? null;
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
