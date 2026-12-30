"use server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { exams, preferences, subjects, timetableSlots, topics, users } from "@/db/schema";
import { authedAction, hhmm, isoDate } from "../action";
import { getCurrentUser } from "../auth";
import { regeneratePlan } from "../services/plan";

const schema = z.object({
  name: z.string().trim().max(60).optional(),
  locale: z.enum(["he", "en"]).default("he"),
  grade: z.string().max(40).optional(),
  subjects: z
    .array(
      z.object({
        tempId: z.string().max(40),
        name: z.string().trim().min(1).max(80),
        kind: z.enum(["math", "english", "history", "biology", "physics", "chemistry", "language", "literature", "other"]),
        color: z.string().max(20),
        topics: z.array(z.string().trim().min(1).max(120)).max(50),
      }),
    )
    .max(30),
  exams: z.array(z.object({ subjectTempId: z.string().max(40).nullable(), title: z.string().trim().min(1).max(120), date: isoDate })).max(50),
  slots: z
    .array(z.object({ dayOfWeek: z.number().int().min(0).max(6), startTime: hhmm, endTime: hhmm, title: z.string().trim().min(1).max(80), subjectTempId: z.string().max(40).nullable() }))
    .max(80),
  availability: z.array(z.number().int().min(0).max(720)).length(7),
  dailyGoalMinutes: z.number().int().min(5).max(600),
  learningGoals: z.string().max(2000).default(""),
  learningStyle: z.string().max(500).default(""),
  reminderTime: hhmm.default("17:00"),
  scrolyEnabled: z.boolean().default(false),
});

export const completeOnboarding = authedAction(schema, async (input, userId) => {
  await db.transaction(async (tx) => {
    if (input.name) await tx.update(users).set({ name: input.name }).where(eq(users.id, userId));
    const idMap = new Map<string, string>();
    // Doing the setup again adds to what exists instead of making every subject twice.
    const mine = await tx.select({ id: subjects.id, name: subjects.name }).from(subjects).where(eq(subjects.userId, userId));
    for (const s of input.subjects) {
      const row = mine.find((m) => m.name === s.name) ?? (await tx.insert(subjects).values({ userId, name: s.name, kind: s.kind, color: s.color }).returning())[0];
      idMap.set(s.tempId, row.id);
      const have = new Set((await tx.select({ name: topics.name }).from(topics).where(eq(topics.subjectId, row.id))).map((t) => t.name));
      const fresh = s.topics.filter((name) => !have.has(name));
      if (fresh.length)
        await tx.insert(topics).values(fresh.map((name, i) => ({ userId, subjectId: row.id, name, position: have.size + i })));
    }
    const oldExams = await tx.select({ title: exams.title, date: exams.date }).from(exams).where(eq(exams.userId, userId));
    const oldSlots = await tx.select({ day: timetableSlots.dayOfWeek, start: timetableSlots.startTime, title: timetableSlots.title }).from(timetableSlots).where(eq(timetableSlots.userId, userId));
    for (const e of input.exams.filter((e) => !oldExams.some((x) => x.title === e.title && x.date === e.date)))
      await tx.insert(exams).values({ userId, title: e.title, date: e.date, subjectId: e.subjectTempId ? (idMap.get(e.subjectTempId) ?? null) : null });
    for (const s of input.slots.filter((s) => !oldSlots.some((x) => x.day === s.dayOfWeek && x.title === s.title && x.start.slice(0, 5) === s.startTime.slice(0, 5))))
      await tx.insert(timetableSlots).values({
        userId,
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        title: s.title,
        subjectId: s.subjectTempId ? (idMap.get(s.subjectTempId) ?? null) : null,
      });
    const [prev] = await tx.select().from(preferences).where(eq(preferences.userId, userId));
    await tx
      .update(preferences)
      .set({
        locale: input.locale,
        grade: input.grade || null,
        availability: input.availability as [number, number, number, number, number, number, number],
        dailyGoalMinutes: input.dailyGoalMinutes,
        learningGoals: input.learningGoals,
        learningStyle: input.learningStyle,
        notifications: { ...prev.notifications, reminderTime: input.reminderTime },
        scroly: { ...prev.scroly, enabled: input.scrolyEnabled },
        onboardingCompleted: true,
        updatedAt: new Date(),
      })
      .where(eq(preferences.userId, userId));
  });
  (await cookies()).set("lumen_locale", input.locale, { path: "/", maxAge: 31536000 });
  const user = await getCurrentUser();
  const plan = user ? await regeneratePlan(user) : null;
  return { items: plan?.items.length ?? 0 };
});

export const skipOnboarding = authedAction(z.object({}), async (_, userId) => {
  await db.update(preferences).set({ onboardingCompleted: true }).where(eq(preferences.userId, userId));
});
