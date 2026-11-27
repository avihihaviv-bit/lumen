"use client";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock, GraduationCap, ListTodo, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Tabs } from "@/components/ui/tabs";
import { Badge, EmptyState } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/components/providers/i18n";
import { cn } from "@/lib/cn";
import { colorOf } from "@/lib/colors";
import { addDaysISO, daysBetween, formatDateHe, relativeDaysHe } from "@/lib/dates";
import { createExam, createSlot, createTask, deleteExam, deleteSlot, deleteTask, toggleTask, updateExam, updateSlot, updateTask } from "@/server/actions/schedule";

type Subject = { id: string; name: string; color: string };
type Topic = { id: string; name: string; subjectId: string };
type Slot = { id: string; dayOfWeek: number; startTime: string; endTime: string; title: string; subjectId: string | null; kind: string; location: string };
type Exam = { id: string; title: string; date: string; subjectId: string | null; topicIds: string[]; notes: string; targetScore: number | null; resultScore: number | null };
type Task = {
  id: string;
  title: string;
  kind: string;
  subjectId: string | null;
  topicId: string | null;
  dueDate: string | null;
  priority: number;
  size: string;
  estimatedMinutes: number;
  completedAt: string | null;
};

type Tab = "week" | "timetable" | "exams" | "tasks";

export function ScheduleClient(props: { today: string; subjects: Subject[]; topics: Topic[]; slots: Slot[]; exams: Exam[]; tasks: Task[]; availability: number[] }) {
  const sp = useSearchParams();
  const initial = (sp.get("tab") as Tab) || "week";
  const [tab, setTab] = useState<Tab>(["week", "timetable", "exams", "tasks"].includes(initial) ? initial : "week");
  return (
    <div>
      <Tabs
        value={tab}
        onChange={setTab}
        className="mb-5"
        items={[
          { value: "week", label: <span className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4" />שבוע</span> },
          { value: "timetable", label: <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" />מערכת שעות</span> },
          { value: "exams", label: <span className="flex items-center gap-1.5"><GraduationCap className="h-4 w-4" />מבחנים</span> },
          { value: "tasks", label: <span className="flex items-center gap-1.5"><ListTodo className="h-4 w-4" />משימות</span> },
        ]}
      />
      {tab === "week" && <WeekView {...props} />}
      {tab === "timetable" && <TimetableEditor {...props} />}
      {tab === "exams" && <ExamsView {...props} />}
      {tab === "tasks" && <TasksView {...props} />}
    </div>
  );
}

// ───────────────────────── Week ─────────────────────────
function WeekView({ today, subjects, slots, exams, tasks, availability }: Parameters<typeof ScheduleClient>[0]) {
  const { dict } = useI18n();
  const [offset, setOffset] = useState(0);
  const wd = new Date(today + "T12:00:00Z").getUTCDay();
  const start = addDaysISO(today, -wd + offset * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDaysISO(start, i));
  const [selected, setSelected] = useState(today);
  const subj = (id: string | null) => subjects.find((s) => s.id === id);

  const dayContent = (d: string, i: number) => {
    const daySlots = slots.filter((s) => s.dayOfWeek === i).sort((a, b) => a.startTime.localeCompare(b.startTime));
    const dayExams = exams.filter((e) => e.date === d);
    const dayTasks = tasks.filter((t) => t.dueDate === d && !t.completedAt);
    return { daySlots, dayExams, dayTasks };
  };

  const renderDay = (d: string, i: number, compact: boolean) => {
    const { daySlots, dayExams, dayTasks } = dayContent(d, i);
    const empty = !daySlots.length && !dayExams.length && !dayTasks.length;
    return (
      <div className="space-y-1.5">
        {dayExams.map((e) => (
          <div key={e.id} className="rounded-lg bg-danger-soft px-2.5 py-2 text-xs font-semibold text-danger">
            📝 {e.title}
          </div>
        ))}
        {dayTasks.map((t) => (
          <div key={t.id} className="rounded-lg bg-warning-soft px-2.5 py-1.5 text-xs text-warning">
            ✓ {t.title}
          </div>
        ))}
        {daySlots.map((s) => {
          const c = colorOf(subj(s.subjectId)?.color ?? (s.kind === "study" ? "teal" : s.kind === "commitment" ? "amber" : "indigo"));
          return (
            <div key={s.id} className="rounded-lg px-2.5 py-1.5 text-xs" style={{ background: `${c}1a`, borderInlineStart: `3px solid ${c}` }}>
              <div className="font-medium truncate">{s.title}</div>
              <div className="text-fg-muted tabular-nums" dir="ltr">
                {s.startTime}–{s.endTime}
              </div>
            </div>
          );
        })}
        {availability[i] > 0 && (
          <div className="rounded-lg border border-dashed border-accent/50 px-2.5 py-1.5 text-xs text-accent">{availability[i]} דק׳ זמינות ללמידה</div>
        )}
        {empty && !availability[i] && !compact && <p className="text-xs text-fg-subtle py-2 text-center">יום פנוי</p>}
      </div>
    );
  };

  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-center justify-between mb-4">
        <Button variant="ghost" size="icon" onClick={() => setOffset((o) => o - 1)} aria-label="שבוע קודם">
          <ChevronRight className="h-5 w-5 ltr:rotate-180" />
        </Button>
        <div className="text-center">
          <div className="font-semibold">
            {formatDateHe(days[0])} – {formatDateHe(days[6])}
          </div>
          {offset !== 0 && (
            <button className="text-xs text-primary" onClick={() => setOffset(0)}>
              חזרה לשבוע הנוכחי
            </button>
          )}
        </div>
        <Button variant="ghost" size="icon" onClick={() => setOffset((o) => o + 1)} aria-label="שבוע הבא">
          <ChevronLeft className="h-5 w-5 ltr:rotate-180" />
        </Button>
      </div>

      {/* Mobile: day picker + list */}
      <div className="lg:hidden">
        <div className="grid grid-cols-7 gap-1 mb-4">
          {days.map((d, i) => (
            <button
              key={d}
              onClick={() => setSelected(d)}
              className={cn("rounded-xl py-2 text-center text-xs", selected === d ? "bg-primary text-primary-fg" : d === today ? "bg-primary-soft text-primary" : "bg-subtle")}
            >
              <div>{dict.weekdaysShort[i]}</div>
              <div className="font-semibold text-sm">{Number(d.slice(8))}</div>
            </button>
          ))}
        </div>
        {renderDay(selected, days.indexOf(selected) >= 0 ? days.indexOf(selected) : 0, false)}
      </div>

      {/* Desktop grid */}
      <div className="hidden lg:grid grid-cols-7 gap-2">
        {days.map((d, i) => (
          <div key={d} className={cn("rounded-xl p-2 min-h-56", d === today ? "bg-primary-soft/50 ring-1 ring-primary/30" : "bg-subtle/50")}>
            <div className="mb-2 text-center">
              <div className="text-xs text-fg-muted">{dict.weekdays[i]}</div>
              <div className={cn("text-lg font-bold", d === today && "text-primary")}>{Number(d.slice(8))}</div>
            </div>
            {renderDay(d, i, true)}
          </div>
        ))}
      </div>
    </div>
  );
}

// ───────────────────────── Timetable ─────────────────────────
function TimetableEditor({ subjects, slots }: Parameters<typeof ScheduleClient>[0]) {
  const { dict } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<Partial<Slot> | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string>();

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    const data = {
      dayOfWeek: editing.dayOfWeek ?? 0,
      startTime: editing.startTime ?? "08:00",
      endTime: editing.endTime ?? "08:45",
      title: editing.title ?? "",
      subjectId: editing.subjectId || null,
      kind: (editing.kind as "school" | "study" | "commitment") ?? "school",
      location: editing.location ?? "",
    };
    const r = editing.id ? await updateSlot({ id: editing.id, data }) : await createSlot(data);
    setSaving(false);
    if (!r.ok) return setErr(Object.values(r.fieldErrors ?? {})[0] ?? r.error);
    setEditing(null);
    router.refresh();
  };
  const remove = async (id: string) => {
    const r = await deleteSlot({ id });
    if (!r.ok) toast({ tone: "error", title: r.error });
    router.refresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-fg-muted">מערכת קבועה שחוזרת כל שבוע. שיעורים, זמני למידה קבועים ומחויבויות אישיות.</p>
        <Button onClick={() => (setErr(undefined), setEditing({ dayOfWeek: 0, startTime: "08:00", endTime: "08:45", kind: "school" }))}>
          <Plus className="h-4 w-4" /> הוספה
        </Button>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {dict.weekdays.map((day, i) => {
          const list = slots.filter((s) => s.dayOfWeek === i).sort((a, b) => a.startTime.localeCompare(b.startTime));
          return (
            <div key={day} className="card p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold">{day}</h3>
                <button onClick={() => (setErr(undefined), setEditing({ dayOfWeek: i, startTime: list.at(-1)?.endTime ?? "08:00", endTime: "", kind: "school" }))} className="text-primary text-xs flex items-center gap-1">
                  <Plus className="h-3.5 w-3.5" /> הוספה
                </button>
              </div>
              {list.length ? (
                <ul className="space-y-1.5">
                  {list.map((s) => {
                    const c = colorOf(subjects.find((x) => x.id === s.subjectId)?.color ?? "indigo");
                    return (
                      <li key={s.id} className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-subtle">
                        <span className="h-8 w-1 rounded-full" style={{ background: c }} />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium truncate">{s.title}</div>
                          <div className="text-xs text-fg-muted" dir="ltr" style={{ textAlign: "end" }}>
                            {s.startTime}–{s.endTime}
                          </div>
                        </div>
                        <Badge>{{ school: "שיעור", study: "למידה", commitment: "מחויבות" }[s.kind] ?? s.kind}</Badge>
                        <button onClick={() => (setErr(undefined), setEditing(s))} className="p-1 text-fg-subtle hover:text-fg" aria-label={`עריכת ${s.title}`}>
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => remove(s.id)} className="p-1 text-fg-subtle hover:text-danger" aria-label={`מחיקת ${s.title}`}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-xs text-fg-subtle">אין פריטים</p>
              )}
            </div>
          );
        })}
      </div>

      {editing && (
        <Modal
          open
          onClose={() => setEditing(null)}
          title={editing.id ? "עריכת פריט" : "פריט חדש במערכת"}
          footer={
            <>
              <Button variant="ghost" onClick={() => setEditing(null)}>
                {dict.common.cancel}
              </Button>
              <Button onClick={save} loading={saving}>
                {dict.common.save}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="סוג">
                <Select value={editing.kind} onChange={(e) => setEditing({ ...editing, kind: e.target.value })}>
                  <option value="school">שיעור בבית הספר</option>
                  <option value="study">זמן למידה קבוע</option>
                  <option value="commitment">מחויבות אישית</option>
                </Select>
              </Field>
              <Field label="יום">
                <Select value={editing.dayOfWeek} onChange={(e) => setEditing({ ...editing, dayOfWeek: Number(e.target.value) })}>
                  {dict.weekdays.map((d, i) => (
                    <option key={d} value={i}>
                      {d}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="מקצוע">
              <Select
                value={editing.subjectId ?? ""}
                onChange={(e) => {
                  const s = subjects.find((x) => x.id === e.target.value);
                  setEditing({ ...editing, subjectId: e.target.value || null, title: s ? s.name : editing.title });
                }}
              >
                <option value="">—</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="כותרת" error={err}>
              <Input value={editing.title ?? ""} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="למשל: מתמטיקה / חוג כדורסל" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="התחלה">
                <Input type="time" value={editing.startTime ?? ""} onChange={(e) => setEditing({ ...editing, startTime: e.target.value })} />
              </Field>
              <Field label="סיום">
                <Input type="time" value={editing.endTime ?? ""} onChange={(e) => setEditing({ ...editing, endTime: e.target.value })} />
              </Field>
            </div>
            <Field label="מיקום" hint={dict.common.optional}>
              <Input value={editing.location ?? ""} onChange={(e) => setEditing({ ...editing, location: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ───────────────────────── Exams ─────────────────────────
function ExamsView({ today, subjects, topics, exams }: Parameters<typeof ScheduleClient>[0]) {
  const { dict } = useI18n();
  const router = useRouter();
  const [editing, setEditing] = useState<Partial<Exam> | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string>();
  const upcoming = exams.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const past = exams.filter((e) => e.date < today).sort((a, b) => b.date.localeCompare(a.date));

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    const base = {
      title: editing.title ?? "",
      date: editing.date ?? "",
      subjectId: editing.subjectId || null,
      topicIds: editing.topicIds ?? [],
      notes: editing.notes ?? "",
      targetScore: editing.targetScore ?? null,
    };
    const r = editing.id ? await updateExam({ ...base, id: editing.id, resultScore: editing.resultScore ?? null }) : await createExam(base);
    setSaving(false);
    if (!r.ok) return setErr(Object.values(r.fieldErrors ?? {})[0] ?? r.error);
    setEditing(null);
    router.refresh();
  };
  const remove = async (id: string) => {
    if (!confirm(dict.common.confirmDelete)) return;
    await deleteExam({ id });
    router.refresh();
  };

  const ExamCard = ({ e }: { e: Exam }) => {
    const s = subjects.find((x) => x.id === e.subjectId);
    const d = daysBetween(today, e.date);
    const names = e.topicIds.map((id) => topics.find((t) => t.id === id)?.name).filter(Boolean);
    return (
      <div className="card p-4 flex gap-4">
        <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-center" style={{ background: `${colorOf(s?.color)}1f`, color: colorOf(s?.color) }}>
          {d >= 0 ? (
            <div>
              <div className="text-xl font-bold leading-none">{d}</div>
              <div className="text-[10px]">ימים</div>
            </div>
          ) : (
            <GraduationCap className="h-6 w-6" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-semibold">{e.title}</h3>
              <p className="text-xs text-fg-muted">
                {s?.name ?? "ללא מקצוע"} · {formatDateHe(e.date, { weekday: "long", day: "numeric", month: "long" })} · {relativeDaysHe(d)}
              </p>
            </div>
            <div className="flex gap-1">
              <button onClick={() => (setErr(undefined), setEditing(e))} className="p-1.5 text-fg-subtle hover:text-fg" aria-label="עריכה">
                <Pencil className="h-4 w-4" />
              </button>
              <button onClick={() => remove(e.id)} className="p-1.5 text-fg-subtle hover:text-danger" aria-label="מחיקה">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {names.length ? names.map((n) => <Badge key={n}>{n}</Badge>) : <Badge>כל נושאי המקצוע</Badge>}
            {e.targetScore != null && <Badge tone="primary">יעד: {e.targetScore}</Badge>}
            {e.resultScore != null && <Badge tone="success">ציון: {e.resultScore}</Badge>}
          </div>
          {e.notes && <p className="mt-2 text-xs text-fg-muted">{e.notes}</p>}
        </div>
      </div>
    );
  };

  const subjTopics = topics.filter((t) => t.subjectId === editing?.subjectId);

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Button onClick={() => (setErr(undefined), setEditing({ date: addDaysISO(today, 7), topicIds: [], subjectId: subjects[0]?.id ?? null }))}>
          <Plus className="h-4 w-4" /> מבחן חדש
        </Button>
      </div>
      {upcoming.length === 0 && past.length === 0 ? (
        <div className="card">
          <EmptyState icon={<GraduationCap className="h-6 w-6" />} title="אין מבחנים" description="הוסיפו מבחנים כדי שהמאמן יתעדף את הנושאים הנכונים בזמן הנכון." />
        </div>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2">{upcoming.map((e) => <ExamCard key={e.id} e={e} />)}</div>
          {past.length > 0 && (
            <>
              <h3 className="text-sm font-semibold text-fg-muted pt-2">מבחנים שעברו</h3>
              <div className="grid gap-3 md:grid-cols-2 opacity-80">{past.map((e) => <ExamCard key={e.id} e={e} />)}</div>
            </>
          )}
        </>
      )}
      {editing && (
        <Modal
          open
          size="lg"
          onClose={() => setEditing(null)}
          title={editing.id ? "עריכת מבחן" : "מבחן חדש"}
          footer={
            <>
              <Button variant="ghost" onClick={() => setEditing(null)}>
                {dict.common.cancel}
              </Button>
              <Button onClick={save} loading={saving}>
                {dict.common.save}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <Field label="שם המבחן" error={err}>
              <Input value={editing.title ?? ""} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
            </Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="מקצוע">
                <Select value={editing.subjectId ?? ""} onChange={(e) => setEditing({ ...editing, subjectId: e.target.value || null, topicIds: [] })}>
                  <option value="">—</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="תאריך">
                <Input type="date" value={editing.date ?? ""} onChange={(e) => setEditing({ ...editing, date: e.target.value })} />
              </Field>
            </div>
            {subjTopics.length > 0 && (
              <div>
                <div className="text-sm font-medium mb-2">נושאים במבחן (ללא בחירה = כל המקצוע)</div>
                <div className="flex flex-wrap gap-2">
                  {subjTopics.map((t) => {
                    const on = editing.topicIds?.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        onClick={() => setEditing({ ...editing, topicIds: on ? editing.topicIds!.filter((x) => x !== t.id) : [...(editing.topicIds ?? []), t.id] })}
                        className={cn("flex items-center gap-1 rounded-full border px-3 py-1 text-sm", on ? "border-primary bg-primary-soft text-primary" : "border-border")}
                        aria-pressed={on}
                      >
                        {on && <Check className="h-3.5 w-3.5" />}
                        {t.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="ציון יעד" hint={dict.common.optional}>
                <Input type="number" min={0} max={100} value={editing.targetScore ?? ""} onChange={(e) => setEditing({ ...editing, targetScore: e.target.value === "" ? null : Number(e.target.value) })} />
              </Field>
              {editing.id && (
                <Field label="ציון שהתקבל" hint="אחרי המבחן">
                  <Input type="number" min={0} max={100} value={editing.resultScore ?? ""} onChange={(e) => setEditing({ ...editing, resultScore: e.target.value === "" ? null : Number(e.target.value) })} />
                </Field>
              )}
            </div>
            <Field label="הערות" hint={dict.common.optional}>
              <Textarea value={editing.notes ?? ""} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ───────────────────────── Tasks ─────────────────────────
function TasksView({ today, subjects, topics, tasks }: Parameters<typeof ScheduleClient>[0]) {
  const { dict } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<Partial<Task> | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string>();
  const [showDone, setShowDone] = useState(false);
  const open = useMemo(() => tasks.filter((t) => !t.completedAt).sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.priority - b.priority), [tasks]);
  const done = tasks.filter((t) => t.completedAt);

  const groups = {
    big: open.filter((t) => t.size === "big"),
    medium: open.filter((t) => t.size === "medium"),
    small: open.filter((t) => t.size === "small"),
  };

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    const data = {
      title: editing.title ?? "",
      kind: (editing.kind as "homework") ?? "homework",
      subjectId: editing.subjectId || null,
      topicId: editing.topicId || null,
      dueDate: editing.dueDate || null,
      priority: editing.priority ?? 2,
      size: (editing.size as "medium") ?? "medium",
      estimatedMinutes: editing.estimatedMinutes ?? 30,
    };
    const r = editing.id ? await updateTask({ ...data, id: editing.id }) : await createTask(data);
    setSaving(false);
    if (!r.ok) return setErr(Object.values(r.fieldErrors ?? {})[0] ?? r.error);
    setEditing(null);
    router.refresh();
  };
  const toggle = async (t: Task) => {
    const r = await toggleTask({ id: t.id, done: !t.completedAt });
    if (!r.ok) toast({ tone: "error", title: r.error });
    router.refresh();
  };
  const remove = async (id: string) => {
    await deleteTask({ id });
    router.refresh();
  };

  const Row = ({ t }: { t: Task }) => {
    const s = subjects.find((x) => x.id === t.subjectId);
    const d = t.dueDate ? daysBetween(today, t.dueDate) : null;
    return (
      <li className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-subtle">
        <button
          onClick={() => toggle(t)}
          className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-md border-2", t.completedAt ? "border-success bg-success text-white" : "border-border-strong hover:border-primary")}
          aria-label={t.completedAt ? "סימון כלא הושלם" : "סימון כהושלם"}
          aria-pressed={!!t.completedAt}
        >
          {t.completedAt && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
        </button>
        <div className="flex-1 min-w-0">
          <div className={cn("text-sm font-medium", t.completedAt && "line-through text-fg-muted")}>{t.title}</div>
          <div className="text-xs text-fg-muted flex flex-wrap gap-x-2">
            {s && <span style={{ color: colorOf(s.color) }}>{s.name}</span>}
            {d !== null && <span className={cn(d < 0 && !t.completedAt && "text-danger")}>{relativeDaysHe(d)}</span>}
            <span>{t.estimatedMinutes} דק׳</span>
          </div>
        </div>
        {t.priority === 1 && <Badge tone="danger">דחוף</Badge>}
        <button onClick={() => (setErr(undefined), setEditing(t))} className="p-1 text-fg-subtle hover:text-fg" aria-label="עריכה">
          <Pencil className="h-4 w-4" />
        </button>
        <button onClick={() => remove(t.id)} className="p-1 text-fg-subtle hover:text-danger" aria-label="מחיקה">
          <Trash2 className="h-4 w-4" />
        </button>
      </li>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-fg-muted max-w-xl">
          המשימות מאורגנות בשיטת <b>1-3-5</b>: משימה גדולה אחת, שלוש בינוניות וחמש קטנות. זו מסגרת לתעדוף — לא חובה למלא אותה כל יום.
        </p>
        <Button onClick={() => (setErr(undefined), setEditing({ dueDate: today, priority: 2, size: "medium", estimatedMinutes: 30, kind: "homework" }))}>
          <Plus className="h-4 w-4" /> משימה חדשה
        </Button>
      </div>
      {open.length === 0 ? (
        <div className="card">
          <EmptyState icon={<ListTodo className="h-6 w-6" />} title="אין משימות פתוחות" description="שיעורי בית, פרויקטים וחזרות — הכל במקום אחד, והמאמן ישבץ אותם בתוכנית." />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {(
            [
              ["big", "משימה גדולה (1)", 1],
              ["medium", "בינוניות (3)", 3],
              ["small", "קטנות (5)", 5],
            ] as const
          ).map(([k, label, cap]) => (
            <div key={k} className="card p-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold text-sm">{label}</h3>
                <Badge tone={groups[k].length > cap ? "warning" : "neutral"}>
                  {groups[k].length}/{cap}
                </Badge>
              </div>
              {groups[k].length ? (
                <ul className="-mx-2">{groups[k].map((t) => <Row key={t.id} t={t} />)}</ul>
              ) : (
                <p className="text-xs text-fg-subtle px-1">אין משימות</p>
              )}
              {groups[k].length > cap && <p className="mt-2 text-xs text-warning">יותר מ-{cap} משימות בקטגוריה — אולי כדאי לדחות חלק.</p>}
            </div>
          ))}
        </div>
      )}
      {done.length > 0 && (
        <div>
          <button className="text-sm text-fg-muted hover:text-fg" onClick={() => setShowDone((s) => !s)}>
            {showDone ? "הסתרת" : "הצגת"} משימות שהושלמו ({done.length})
          </button>
          {showDone && <ul className="card mt-2 p-2">{done.map((t) => <Row key={t.id} t={t} />)}</ul>}
        </div>
      )}

      {editing && (
        <Modal
          open
          onClose={() => setEditing(null)}
          title={editing.id ? "עריכת משימה" : "משימה חדשה"}
          footer={
            <>
              <Button variant="ghost" onClick={() => setEditing(null)}>
                {dict.common.cancel}
              </Button>
              <Button onClick={save} loading={saving}>
                {dict.common.save}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <Field label="משימה" error={err}>
              <Input value={editing.title ?? ""} onChange={(e) => setEditing({ ...editing, title: e.target.value })} autoFocus />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="סוג">
                <Select value={editing.kind} onChange={(e) => setEditing({ ...editing, kind: e.target.value })}>
                  <option value="homework">שיעורי בית</option>
                  <option value="project">פרויקט</option>
                  <option value="study">למידה</option>
                  <option value="review">חזרה</option>
                  <option value="other">אחר</option>
                </Select>
              </Field>
              <Field label="תאריך יעד">
                <Input type="date" value={editing.dueDate ?? ""} onChange={(e) => setEditing({ ...editing, dueDate: e.target.value })} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="מקצוע">
                <Select value={editing.subjectId ?? ""} onChange={(e) => setEditing({ ...editing, subjectId: e.target.value || null, topicId: null })}>
                  <option value="">—</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="נושא">
                <Select value={editing.topicId ?? ""} onChange={(e) => setEditing({ ...editing, topicId: e.target.value || null })}>
                  <option value="">—</option>
                  {topics
                    .filter((t) => t.subjectId === editing.subjectId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </Select>
              </Field>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Field label="עדיפות">
                <Select value={editing.priority} onChange={(e) => setEditing({ ...editing, priority: Number(e.target.value) })}>
                  <option value={1}>גבוהה</option>
                  <option value={2}>רגילה</option>
                  <option value={3}>נמוכה</option>
                </Select>
              </Field>
              <Field label="גודל (1-3-5)">
                <Select value={editing.size} onChange={(e) => setEditing({ ...editing, size: e.target.value })}>
                  <option value="big">גדולה</option>
                  <option value="medium">בינונית</option>
                  <option value="small">קטנה</option>
                </Select>
              </Field>
              <Field label="דקות">
                <Input type="number" min={5} max={600} value={editing.estimatedMinutes ?? 30} onChange={(e) => setEditing({ ...editing, estimatedMinutes: Number(e.target.value) || 30 })} />
              </Field>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
