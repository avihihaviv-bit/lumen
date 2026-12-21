import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { FolderKanban } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { projects, subjects, tasks, timetableSlots } from "@/db/schema";
import { aiConfigured } from "@/server/ai";
import { PageHeader } from "@/components/ui/misc";
import { ProjectsClient, type ProjectView } from "@/components/projects/projects-client";

export const metadata = { title: "פרויקטים" };

export default async function ProjectsPage() {
  const user = await requireUser();
  const [list, aiReady] = await Promise.all([db.select().from(projects).where(eq(projects.userId, user.id)).orderBy(desc(projects.createdAt)), aiConfigured()]);
  const ids = list.map((p) => p.id);
  const [ts, slots, subs] = ids.length
    ? await Promise.all([
        db.select().from(tasks).where(and(eq(tasks.userId, user.id), inArray(tasks.projectId, ids))).orderBy(asc(tasks.createdAt)),
        db.select().from(timetableSlots).where(and(eq(timetableSlots.userId, user.id), inArray(timetableSlots.projectId, ids))).orderBy(asc(timetableSlots.dayOfWeek), asc(timetableSlots.startTime)),
        db.select({ id: subjects.id, name: subjects.name }).from(subjects).where(eq(subjects.userId, user.id)),
      ])
    : [[], [], []];
  const subName = new Map(subs.map((s) => [s.id, s.name]));
  const view: ProjectView[] = list.map((p) => ({
    id: p.id,
    title: p.title,
    dueDate: p.dueDate,
    tasks: ts.filter((t) => t.projectId === p.id).map((t) => ({ id: t.id, title: t.title, minutes: t.estimatedMinutes, done: !!t.completedAt, subject: t.subjectId ? (subName.get(t.subjectId) ?? "") : "" })),
    slots: slots.filter((s) => s.projectId === p.id).map((s) => ({ id: s.id, day: s.dayOfWeek, start: s.startTime, end: s.endTime, subject: s.subjectId ? (subName.get(s.subjectId) ?? "") : "" })),
  }));
  return (
    <div>
      <PageHeader title="פרויקטים" description="ספרו מה הפרויקט — נחלק אותו לשלבים לפי מקצוע (אנגלית, פיזיקה, מתמטיקה, אחר) ונכניס שעות קבועות למערכת השבועית." icon={<FolderKanban className="h-5 w-5" />} />
      <ProjectsClient projects={view} aiReady={aiReady} />
    </div>
  );
}
