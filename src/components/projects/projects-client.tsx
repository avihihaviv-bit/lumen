"use client";
import { NumberInput } from "@/components/ui/number-input";
import { useState } from "react";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CalendarPlus, Check, Clock, Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Alert, Badge, Progress } from "@/components/ui/misc";
import { Spinner } from "@/components/ui/spinner";
import { deleteProject, draftProject, saveProject } from "@/server/actions/projects";
import { toggleTask } from "@/server/actions/schedule";
import { PROJECT_SUBJECTS, minutesBySubject, type ProjectSubject } from "@/lib/domain/project-plan";
import { formatMinutes } from "@/lib/dates";

export type ProjectView = {
  id: string;
  title: string;
  dueDate: string | null;
  tasks: { id: string; title: string; minutes: number; done: boolean; subject: string }[];
  slots: { id: string; day: number; start: string; end: string; subject: string }[];
};
let stepKey = 0;
const newStep = (minutes: number) => ({ key: ++stepKey, title: "", subject: "other" as ProjectSubject, minutes });
type Step = { key: number; title: string; subject: ProjectSubject; minutes: number };

const DAY = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
const subjName = (k: ProjectSubject) => PROJECT_SUBJECTS.find((s) => s.key === k)!.name;

export function ProjectsClient({ projects, aiReady }: { projects: ProjectView[]; aiReady: boolean }) {
  const router = useRouter();
  const [request, setRequest] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [title, setTitle] = useState("");
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [busy, setBusy] = useState<"draft" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const draft = async () => {
    setBusy("draft");
    setError(null);
    setNotice(null);
    const r = await draftProject({ request, dueDate: dueDate || null });
    setBusy(null);
    if (!r.ok) return setError(r.error);
    setTitle(r.data.title);
    setSteps(r.data.steps.map((s) => ({ ...s, key: ++stepKey })));
  };

  const manual = () => {
    setError(null);
    setNotice(null);
    setTitle(request.trim().split("\n")[0].slice(0, 60));
    setSteps([newStep(60)]);
  };

  const save = async () => {
    if (!steps) return;
    setBusy("save");
    setError(null);
    const r = await saveProject({ title, description: request, dueDate: dueDate || null, steps: steps.filter((s) => s.title.trim()).map(({ title: t, subject, minutes }) => ({ title: t, subject, minutes })) });
    setBusy(null);
    if (!r.ok) return setError(r.fieldErrors?.title ? `שם הפרויקט: ${r.fieldErrors.title}` : r.error);
    setNotice(r.data.slots < r.data.wanted ? `הפרויקט נשמר. נכנסו ${r.data.slots} מתוך ${r.data.wanted} שעות שבועיות — לא נמצא מספיק זמן פנוי בערבים.` : `הפרויקט נשמר ו-${r.data.slots} שעות שבועיות נכנסו למערכת.`);
    setSteps(null);
    setRequest("");
    setDueDate("");
    router.refresh();
  };

  const upd = (i: number, p: Partial<Step>) => setSteps((s) => s!.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const totals = steps ? minutesBySubject(steps.filter((s) => s.title.trim())) : null;

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger" title={error} />}
      {notice && (
        <Alert tone="success" title={notice}>
          <Link href="/schedule" className="underline">
            לצפייה במערכת השבועית
          </Link>
        </Alert>
      )}

      {!steps ? (
        <div className="card space-y-4 p-5">
          <Field label="מה הפרויקט?" hint='למשל: "עבודה על חוקי ניוטון עם מצגת באנגלית וחישובים"'>
            <Textarea value={request} onChange={(e) => setRequest(e.target.value)} className="min-h-24" dir="auto" />
          </Field>
          <Field label="תאריך הגשה (לא חובה)">
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="max-w-xs" />
          </Field>
          {!aiReady && (
            <Alert tone="warning" title="אין מפתח AI">
              כדי שה-AI יחלק את הפרויקט צריך מפתח בעמוד מפתחות AI שבתפריט. אפשר גם להוסיף שלבים ידנית.
            </Alert>
          )}
          <div className="flex flex-wrap gap-2">
            {aiReady && (
              <Button onClick={draft} disabled={request.trim().length < 5 || busy !== null}>
                {busy === "draft" ? <Spinner className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />} תכנן לי את הפרויקט
              </Button>
            )}
            <Button variant={aiReady ? "outline" : "primary"} onClick={manual} disabled={busy !== null}>
              <Plus className="h-4 w-4" /> שלבים ידנית
            </Button>
          </div>
        </div>
      ) : (
        <div className="card space-y-4 p-5">
          <Field label="שם הפרויקט">
            <Input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <div className="space-y-2">
            <p className="text-sm font-semibold">שלבים — אפשר לערוך לפני השמירה</p>
            {steps.map((s, i) => (
              <div key={s.key} className="grid grid-cols-[1fr_auto_auto] items-center gap-2 border-b border-border pb-2 sm:grid-cols-[1fr_auto_auto_auto] sm:border-0 sm:pb-0">
                <Input value={s.title} onChange={(e) => upd(i, { title: e.target.value })} maxLength={200} className="col-span-3 sm:col-span-1" placeholder="מה עושים בשלב הזה" aria-label={`שלב ${i + 1}`} dir="auto" />
                <Select value={s.subject} onChange={(e) => upd(i, { subject: e.target.value as ProjectSubject })} aria-label={`המקצוע של שלב ${i + 1}`} className="w-full sm:w-28">
                  {PROJECT_SUBJECTS.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.name}
                    </option>
                  ))}
                </Select>
                <NumberInput min={10} max={600} step={5} value={s.minutes} onChange={(minutes) => upd(i, { minutes })} aria-label={`דקות לשלב ${i + 1}`} className="w-20" />
                <button type="button" onClick={() => setSteps(steps.filter((_, j) => j !== i))} aria-label={`הסרת שלב ${i + 1}`} className="hit p-1 text-fg-muted hover:text-danger">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            <Button variant="ghost" size="sm" onClick={() => setSteps([...steps, newStep(45)])}>
              <Plus className="h-4 w-4" /> שלב
            </Button>
          </div>
          {totals && totals.size > 0 && (
            <div className="flex flex-wrap gap-2">
              {[...totals].map(([k, m]) => (
                <Badge key={k} tone="primary">
                  {subjName(k)}: {formatMinutes(m)}
                </Badge>
              ))}
            </div>
          )}
          <p className="text-xs text-fg-muted">בשמירה: כל שלב יהפוך למשימה, ולכל מקצוע ייכנסו שעות קבועות במערכת השבועית (ראשון–חמישי, 16:00–21:00, רק בזמן פנוי).</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={save} disabled={busy !== null || !title.trim() || !steps.some((s) => s.title.trim())}>
              {busy === "save" ? <Spinner className="h-4 w-4" /> : <CalendarPlus className="h-4 w-4" />} שמירה והכנסה למערכת
            </Button>
            <Button variant="ghost" onClick={() => setSteps(null)} disabled={busy !== null}>
              ביטול
            </Button>
          </div>
        </div>
      )}

      {projects.map((p) => (
        <ProjectCard key={p.id} p={p} onChange={() => router.refresh()} />
      ))}
    </div>
  );
}

function ProjectCard({ p, onChange }: { p: ProjectView; onChange: () => void }) {
  const done = p.tasks.filter((t) => t.done).length;
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const toggle = async (id: string, v: boolean) => {
    if (busy) return;
    setBusy(id);
    const r = await toggleTask({ id, done: v });
    setBusy(null);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    onChange();
  };
  const remove = async () => {
    if (!confirm("למחוק את הפרויקט, המשימות והשעות שלו במערכת?")) return;
    const r = await deleteProject({ id: p.id });
    if (!r.ok) return toast({ tone: "error", title: r.error });
    onChange();
  };
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">{p.title}</h2>
          {p.dueDate && <p className="text-xs text-fg-muted">הגשה: {new Date(p.dueDate + "T12:00:00").toLocaleDateString("he-IL")}</p>}
        </div>
        <button type="button" onClick={remove} aria-label={`מחיקת הפרויקט ${p.title}`} className="hit p-1 text-fg-muted hover:text-danger">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      <Progress value={p.tasks.length ? (done / p.tasks.length) * 100 : 0} className="mt-3" />
      <p className="mt-1 text-xs text-fg-muted">
        {done}/{p.tasks.length} שלבים
      </p>
      <ul className="mt-3 space-y-1">
        {p.tasks.map((t) => (
          <li key={t.id} className="flex items-center gap-2 text-sm">
            <button type="button" role="checkbox" aria-checked={t.done} disabled={busy === t.id} onClick={() => toggle(t.id, !t.done)} aria-label={t.title} className={`hit grid h-5 w-5 shrink-0 place-items-center rounded border ${t.done ? "border-primary bg-primary text-primary-fg" : "border-border-strong"}`}>
              {t.done && <Check className="h-3.5 w-3.5" />}
            </button>
            <span className={`flex-1 ${t.done ? "text-fg-muted line-through" : ""}`}>{t.title}</span>
            <Badge>{t.subject}</Badge>
            <span className="text-xs text-fg-muted">{formatMinutes(t.minutes)}</span>
          </li>
        ))}
      </ul>
      {p.slots.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
          {p.slots.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1 rounded-lg bg-subtle px-2 py-1 text-xs">
              <Clock className="h-3 w-3" /> {DAY[s.day]} <span dir="ltr">{s.start}–{s.end}</span> · {s.subject}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
