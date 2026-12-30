"use server";
import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { projects, subjects, tasks, timetableSlots } from "@/db/schema";
import { authedAction, isoDate, uuid, UserFacingError } from "../action";
import { aiConfigured, getAI, recordUsage } from "../ai";
import { getCurrentUser } from "../auth";
import { editTodayPlan } from "../services/plan";
import { localDateISO, daysBetween } from "@/lib/dates";
import { PROJECT_SUBJECTS, minutesBySubject, placeSlots, weeklyHours, type ProjectSubject } from "@/lib/domain/project-plan";

const subjectKey = z.enum(["english", "physics", "math", "other"]);
const step = z.object({ title: z.string().trim().min(1).max(200), subject: subjectKey, minutes: z.number().int().min(10).max(600) });

const PlanSchema = z.object({ title: z.string(), steps: z.array(z.object({ title: z.string(), subject: z.string(), minutes: z.number() })) });

/** AI drafts the project's steps, each assigned to English / Physics / Math / Other with a time estimate. Nothing is saved yet. */
export const draftProject = authedAction(
  z.object({ request: z.string().trim().min(5, "תארו את הפרויקט בכמה מילים").max(4000), dueDate: isoDate.nullish() }),
  async ({ request, dueDate }, userId) => {
    if (!(await aiConfigured())) throw new UserFacingError("כדי שה-AI יתכנן את הפרויקט צריך מפתח AI (עמוד מפתחות AI שבתפריט). אפשר גם להוסיף שלבים ידנית.");
    const ai = await getAI(userId);
    const { data, usage } = await ai.structured({
      system: "אתה מתכנן פרויקטים לימודיים לתלמידי תיכון. מפרק פרויקט לשלבים מעשיים וקצרים, בעברית.",
      messages: [
        {
          role: "user",
          content: `הפרויקט: """${request}"""\n${dueDate ? `תאריך הגשה: ${dueDate}` : ""}\n\nפרק ל-3 עד 10 שלבים ברורים לפי הסדר. לכל שלב: title (פעולה קונקרטית), subject — אחד מ: english, physics, math, other (לפי התחום של אותו שלב; אם לא שייך לאף אחד — other), minutes (הערכה ריאלית, 15-180). החזר גם title קצר לפרויקט.`,
        },
      ],
      schema: PlanSchema,
      schemaName: "project_plan",
    });
    await recordUsage(userId, "project", usage);
    const steps = data.steps
      .slice(0, 12)
      .map((s) => ({
        title: s.title.trim().slice(0, 200),
        subject: (subjectKey.safeParse(s.subject).success ? s.subject : "other") as ProjectSubject,
        minutes: Math.max(10, Math.min(600, Math.round(s.minutes / 5) * 5 || 30)),
      }))
      .filter((s) => s.title);
    if (!steps.length) throw new UserFacingError("ה-AI לא החזיר שלבים. נסו לנסח את הבקשה אחרת.");
    return { title: data.title.trim().slice(0, 120) || request.slice(0, 60), steps };
  },
);

async function subjectIdFor(userId: string, key: ProjectSubject) {
  const meta = PROJECT_SUBJECTS.find((s) => s.key === key)!;
  const mine = await db.select().from(subjects).where(eq(subjects.userId, userId)).orderBy(asc(subjects.createdAt));
  const found = key === "other" ? mine.find((s) => s.name.trim() === meta.name) : (mine.find((s) => s.kind === key) ?? mine.find((s) => s.name.trim() === meta.name));
  if (found) return found.id;
  const [s] = await db.insert(subjects).values({ userId, name: meta.name, kind: key, color: meta.color }).returning();
  return s.id;
}

/** Saves the project: a task per step and weekly study hours per subject placed in free timetable time. */
export const saveProject = authedAction(
  z.object({ title: z.string().trim().min(1, "נא להזין שם לפרויקט").max(120), description: z.string().max(4000).default(""), dueDate: isoDate.nullish(), steps: z.array(step).min(1, "הוסיפו לפחות שלב אחד").max(20) }),
  async ({ title, description, dueDate, steps }, userId) => {
    const user = await getCurrentUser();
    const tz = user?.prefs.timezone ?? "Asia/Jerusalem";
    const daysLeft = dueDate ? Math.max(0, daysBetween(localDateISO(new Date(), tz), dueDate)) : null;
    const ids = new Map<ProjectSubject, string>();
    for (const key of new Set(steps.map((s) => s.subject))) ids.set(key, await subjectIdFor(userId, key));

    const busy = await db.select({ dayOfWeek: timetableSlots.dayOfWeek, startTime: timetableSlots.startTime, endTime: timetableSlots.endTime }).from(timetableSlots).where(eq(timetableSlots.userId, userId));
    const needs = [...minutesBySubject(steps)].map(([subject, m]) => ({ subject, hours: weeklyHours(m, daysLeft) }));
    const placed = placeSlots(needs, busy);
    // All or nothing: never a project without its steps.
    const p = await db.transaction(async (tx) => {
    const [p] = await tx.insert(projects).values({ userId, title, description, dueDate: dueDate ?? null }).returning();
    await tx.insert(tasks).values(
      steps.map((s) => ({ userId, projectId: p.id, title: s.title, kind: "project", subjectId: ids.get(s.subject)!, dueDate: dueDate ?? null, estimatedMinutes: s.minutes, size: s.minutes >= 90 ? "big" : s.minutes >= 40 ? "medium" : "small", source: "plan" })),
    );

    if (placed.length)
      await tx.insert(timetableSlots).values(
        placed.map((s) => ({ userId, projectId: p.id, dayOfWeek: s.dayOfWeek, startTime: s.startTime, endTime: s.endTime, kind: "study", subjectId: ids.get(s.subject)!, title: `${title.slice(0, 50)} · ${PROJECT_SUBJECTS.find((x) => x.key === s.subject)!.name}` })),
      );
    return p;
    });
    revalidatePath("/projects");
    revalidatePath("/schedule");
    revalidatePath("/dashboard");
    return { id: p.id, slots: placed.length, wanted: needs.reduce((a, n) => a + n.hours, 0) };
  },
);

export const deleteProject = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  const own = new Set((await db.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.projectId, id), eq(tasks.userId, userId)))).map((t) => t.id));
  // Tasks and timetable hours of the project are removed with it (on delete cascade).
  await db.delete(projects).where(and(eq(projects.id, id), eq(projects.userId, userId)));
  await editTodayPlan(userId, (i) => (i.taskId && own.has(i.taskId) && !i.done ? null : i));
  revalidatePath("/projects");
  revalidatePath("/schedule");
  revalidatePath("/dashboard");
});
