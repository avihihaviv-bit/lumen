import { Suspense } from "react";
import { asc, eq } from "drizzle-orm";
import { CalendarDays } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { exams, subjects, tasks, timetableSlots, topics } from "@/db/schema";
import { PageHeader } from "@/components/ui/misc";
import { localDateISO } from "@/lib/dates";
import { ScheduleClient } from "./schedule-client";
import { SchoolImport } from "@/components/school/school-import";
import { aiConfigured } from "@/server/ai";

export const metadata = { title: "מערכת ולוח מבחנים" };

export default async function SchedulePage() {
  const user = await requireUser();
  const [subs, tps, slots, ex, ts, aiReady] = await Promise.all([
    db.select({ id: subjects.id, name: subjects.name, color: subjects.color }).from(subjects).where(eq(subjects.userId, user.id)),
    db.select({ id: topics.id, name: topics.name, subjectId: topics.subjectId }).from(topics).where(eq(topics.userId, user.id)).orderBy(asc(topics.position)),
    db.select().from(timetableSlots).where(eq(timetableSlots.userId, user.id)),
    db.select().from(exams).where(eq(exams.userId, user.id)),
    db.select().from(tasks).where(eq(tasks.userId, user.id)),
    aiConfigured(),
  ]);
  return (
    <div>
      <PageHeader title="מערכת שעות, מבחנים ומשימות" description="כל מה שמזין את התוכנית היומית — במקום אחד." icon={<CalendarDays className="h-5 w-5" />} />
      <SchoolImport subjects={subs.map((s) => ({ id: s.id, name: s.name }))} aiReady={aiReady} />
      <Suspense>
        <ScheduleClient
          today={localDateISO(new Date(), user.prefs.timezone)}
          subjects={subs}
          topics={tps}
          slots={slots.map((s) => ({ id: s.id, dayOfWeek: s.dayOfWeek, startTime: s.startTime, endTime: s.endTime, title: s.title, subjectId: s.subjectId, kind: s.kind, location: s.location }))}
          exams={ex.map((e) => ({ id: e.id, title: e.title, date: e.date, subjectId: e.subjectId, topicIds: e.topicIds, notes: e.notes, targetScore: e.targetScore, resultScore: e.resultScore }))}
          tasks={ts.map((t) => ({ id: t.id, title: t.title, kind: t.kind, subjectId: t.subjectId, topicId: t.topicId, dueDate: t.dueDate, priority: t.priority, size: t.size, estimatedMinutes: t.estimatedMinutes, completedAt: t.completedAt?.toISOString() ?? null }))}
          availability={user.prefs.availability}
        />
      </Suspense>
    </div>
  );
}
