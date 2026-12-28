"use client";
import { NumberInput } from "@/components/ui/number-input";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Plus, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, Switch } from "@/components/ui/form";
import { Alert, Badge } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/components/providers/i18n";
import { completeOnboarding, skipOnboarding } from "@/server/actions/onboarding";
import { COLOR_KEYS, colorOf } from "@/lib/colors";
import { cn } from "@/lib/cn";
import { Logo } from "@/components/shell/logo";

type Kind = "math" | "english" | "history" | "biology" | "physics" | "chemistry" | "language" | "literature" | "other";
type Subj = { tempId: string; name: string; kind: Kind; color: string; topics: string[] };
type ExamDraft = { subjectTempId: string | null; title: string; date: string };
type SlotDraft = { dayOfWeek: number; startTime: string; endTime: string; title: string; subjectTempId: string | null };

const PRESETS: { name: string; kind: Kind; topics: string[] }[] = [
  { name: "מתמטיקה", kind: "math", topics: ["משוואות ריבועיות", "פונקציות", "הסתברות", "גאומטריה"] },
  { name: "אנגלית", kind: "english", topics: ["אוצר מילים", "הבנת הנקרא", "דקדוק", "כתיבה"] },
  { name: "היסטוריה", kind: "history", topics: [] },
  { name: "ביולוגיה", kind: "biology", topics: [] },
  { name: "פיזיקה", kind: "physics", topics: [] },
  { name: "כימיה", kind: "chemistry", topics: [] },
  { name: "לשון", kind: "language", topics: [] },
  { name: "ספרות", kind: "literature", topics: [] },
  { name: "תנ״ך", kind: "other", topics: [] },
  { name: "אזרחות", kind: "other", topics: [] },
];

const GRADES = ["ז׳", "ח׳", "ט׳", "י׳", "י״א", "י״ב", "סטודנט/ית", "אחר"];
const STEPS = ["פרופיל", "מקצועות", "מבחנים", "מערכת שעות", "זמן למידה", "יעדים ותזכורות"];

let counter = 0;
const tmp = () => `s${Date.now().toString(36)}${counter++}`;

export function OnboardingWizard({ initialName }: { initialName: string }) {
  const router = useRouter();
  const toast = useToast();
  const { dict } = useI18n();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState(initialName);
  const [locale, setLocale] = useState<"he" | "en">("he");
  const [grade, setGrade] = useState("");
  const [subjects, setSubjects] = useState<Subj[]>([]);
  const [customSubject, setCustomSubject] = useState("");
  const [exams, setExams] = useState<ExamDraft[]>([]);
  const [slots, setSlots] = useState<SlotDraft[]>([]);
  const [availability, setAvailability] = useState([60, 60, 60, 60, 60, 30, 0]);
  const [dailyGoal, setDailyGoal] = useState(45);
  const [goals, setGoals] = useState("");
  const [style, setStyle] = useState("");
  const [reminder, setReminder] = useState("17:00");
  const [scroly, setScroly] = useState(false);

  const removeSubject = (id: string) => {
    setSubjects((s) => s.filter((x) => x.tempId !== id));
    setExams((l) => l.map((x) => (x.subjectTempId === id ? { ...x, subjectTempId: null } : x)));
    setSlots((l) => l.map((x) => (x.subjectTempId === id ? { ...x, subjectTempId: null } : x)));
  };
  const toggleSubject = (p: (typeof PRESETS)[number]) => {
    const existing = subjects.find((s) => s.name === p.name);
    if (existing) removeSubject(existing.tempId);
    else setSubjects((s) => [...s, { tempId: tmp(), name: p.name, kind: p.kind, color: COLOR_KEYS[s.length % COLOR_KEYS.length], topics: p.topics }]);
  };
  const addCustom = () => {
    const n = customSubject.trim();
    if (!n) return;
    if (subjects.some((s) => s.name === n)) return setCustomSubject("");
    const preset = PRESETS.find((p) => p.name === n);
    if (preset) return toggleSubject(preset), setCustomSubject("");
    setSubjects((s) => [...s, { tempId: tmp(), name: n, kind: "other", color: COLOR_KEYS[s.length % COLOR_KEYS.length], topics: [] }]);
    setCustomSubject("");
  };

  // A half-filled row is shown to the student instead of being dropped silently.
  const problem = (at: number) => {
    if (at === 2) {
      const e = exams.find((x) => (x.title.trim() || x.date) && !(x.title.trim() && x.date));
      if (e) return e.title.trim() ? `חסר תאריך למבחן "${e.title}"` : "יש מבחן בלי שם";
    }
    if (at === 3) {
      const s = slots.find((x) => !x.startTime || !x.endTime || x.startTime >= x.endTime);
      if (s) return `בשיעור "${s.title}" שעת הסיום צריכה להיות אחרי שעת ההתחלה`;
    }
    return null;
  };
  const go = (to: number) => {
    const bad = to > step ? problem(step) : null;
    setError(bad);
    if (!bad) setStep(to);
  };

  const finish = async () => {
    if (!reminder) return setError("בחרו שעת תזכורת");
    setSaving(true);
    setError(null);
    const r = await completeOnboarding({
      name: name || undefined,
      locale,
      grade: grade || undefined,
      subjects,
      exams: exams.filter((e) => e.title.trim() && e.date),
      slots: slots.filter((s) => s.title.trim() && s.startTime < s.endTime),
      availability,
      dailyGoalMinutes: dailyGoal,
      learningGoals: goals,
      learningStyle: style,
      reminderTime: reminder,
      scrolyEnabled: scroly,
    });
    setSaving(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    toast({ tone: "success", title: "ההגדרה הושלמה!", body: r.data.items ? "בניתי עבורך תוכנית ראשונה." : undefined });
    router.push("/coach?welcome=1");
    router.refresh();
  };

  const skipAll = async () => {
    const r = await skipOnboarding({});
    if (!r.ok) return setError(r.error);
    router.push("/dashboard");
    router.refresh();
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <Logo />
        <Button variant="ghost" size="sm" onClick={skipAll}>
          אמשיך מאוחר יותר
        </Button>
      </header>

      <main className="mx-auto w-full max-w-2xl px-5 pb-10 flex-1 flex flex-col">
        <ol className="flex gap-1.5 mb-8" aria-label="שלבי ההגדרה">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <div className={cn("h-1.5 rounded-full transition-colors", i <= step ? "bg-primary" : "bg-subtle")} />
              <span className={cn("hidden sm:block mt-2 text-[11px]", i === step ? "text-fg font-medium" : "text-fg-subtle")}>{s}</span>
            </li>
          ))}
        </ol>

        <div key={step} className="card p-6 sm:p-8 animate-fade-in flex-1">
          {step === 0 && (
            <div className="space-y-5">
              <StepTitle title="נעים להכיר!" subtitle="כמה פרטים בסיסיים כדי להתאים את החוויה אליך." />
              <Field label="איך לקרוא לך?" htmlFor="name">
                <Input id="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="שם או כינוי" />
              </Field>
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="שפת הממשק" htmlFor="locale">
                  <Select id="locale" value={locale} onChange={(e) => setLocale(e.target.value as "he" | "en")}>
                    <option value="he">עברית</option>
                    <option value="en">English (חלקי)</option>
                  </Select>
                </Field>
                <Field label="כיתה / שלב" htmlFor="grade" hint={dict.common.optional}>
                  <Select id="grade" value={grade} onChange={(e) => setGrade(e.target.value)}>
                    <option value="">בחירה…</option>
                    {GRADES.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </Select>
                </Field>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <StepTitle title="מה את/ה לומד/ת?" subtitle="בחרו מקצועות. אפשר להוסיף נושאים עכשיו או בהמשך." />
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((p) => {
                  const on = subjects.some((s) => s.name === p.name);
                  return (
                    <button
                      key={p.name}
                      onClick={() => toggleSubject(p)}
                      aria-pressed={on}
                      className={cn(
                        "flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition-all",
                        on ? "border-primary bg-primary-soft text-primary" : "border-border hover:border-border-strong",
                      )}
                    >
                      {on && <Check className="h-3.5 w-3.5" />}
                      {p.name}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <Input value={customSubject} onChange={(e) => setCustomSubject(e.target.value)} placeholder="מקצוע אחר…" maxLength={60} aria-label="מקצוע אחר" onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && addCustom()} />
                <Button variant="secondary" onClick={addCustom} aria-label="הוספת מקצוע">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="space-y-3">
                {subjects.map((s) => (
                  <SubjectTopicsEditor
                    key={s.tempId}
                    subject={s}
                    onChange={(n) => setSubjects((list) => list.map((x) => (x.tempId === s.tempId ? n : x)))}
                    onRemove={() => removeSubject(s.tempId)}
                  />
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <StepTitle title="מבחנים קרובים" subtitle="המאמן יתעדף את החומר לפי התאריכים. אפשר לדלג ולהוסיף בהמשך." />
              {exams.map((e, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto] items-end">
                  <Field label="מקצוע">
                    <Select value={e.subjectTempId ?? ""} onChange={(ev) => setExams((l) => l.map((x, j) => (j === i ? { ...x, subjectTempId: ev.target.value || null } : x)))}>
                      <option value="">—</option>
                      {subjects.map((s) => (
                        <option key={s.tempId} value={s.tempId}>
                          {s.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="שם המבחן">
                    <Input value={e.title} onChange={(ev) => setExams((l) => l.map((x, j) => (j === i ? { ...x, title: ev.target.value } : x)))} placeholder="למשל: בוחן פונקציות" />
                  </Field>
                  <Field label="תאריך">
                    <Input type="date" value={e.date} onChange={(ev) => setExams((l) => l.map((x, j) => (j === i ? { ...x, date: ev.target.value } : x)))} />
                  </Field>
                  <Button variant="ghost" size="icon" onClick={() => setExams((l) => l.filter((_, j) => j !== i))} aria-label={`הסרת מבחן ${i + 1}`}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button variant="soft" onClick={() => setExams((l) => [...l, { subjectTempId: subjects[0]?.tempId ?? null, title: "", date: "" }])}>
                <Plus className="h-4 w-4" /> הוספת מבחן
              </Button>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <StepTitle title="מערכת השעות" subtitle="אופציונלי — עוזר לראות את השבוע במקום אחד. אפשר לעדכן בכל שלב." />
              {slots.map((s, i) => (
                <div key={i} className="grid gap-2 grid-cols-2 sm:grid-cols-[1fr_auto_auto_1.4fr_auto] items-end">
                  <Field label="יום">
                    <Select value={s.dayOfWeek} onChange={(e) => setSlots((l) => l.map((x, j) => (j === i ? { ...x, dayOfWeek: Number(e.target.value) } : x)))}>
                      {dict.weekdays.map((d, di) => (
                        <option key={d} value={di}>
                          {d}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="מ-">
                    <Input type="time" value={s.startTime} onChange={(e) => setSlots((l) => l.map((x, j) => (j === i ? { ...x, startTime: e.target.value } : x)))} />
                  </Field>
                  <Field label="עד">
                    <Input type="time" value={s.endTime} onChange={(e) => setSlots((l) => l.map((x, j) => (j === i ? { ...x, endTime: e.target.value } : x)))} />
                  </Field>
                  <Field label="שיעור">
                    <Select
                      value={s.subjectTempId ?? ""}
                      onChange={(e) => {
                        const subj = subjects.find((x) => x.tempId === e.target.value);
                        setSlots((l) => l.map((x, j) => (j === i ? { ...x, subjectTempId: e.target.value || null, title: subj?.name ?? "שיעור" } : x)));
                      }}
                    >
                      <option value="">אחר</option>
                      {subjects.map((x) => (
                        <option key={x.tempId} value={x.tempId}>
                          {x.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Button variant="ghost" size="icon" onClick={() => setSlots((l) => l.filter((_, j) => j !== i))} aria-label={`הסרת שיעור ${i + 1}`}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button
                variant="soft"
                onClick={() =>
                  setSlots((l) => {
                    const last = l[l.length - 1];
                    const subj = subjects[l.length % Math.max(1, subjects.length)];
                    return [...l, { dayOfWeek: last?.dayOfWeek ?? 0, startTime: last?.endTime ?? "08:00", endTime: addMinutes(last?.endTime ?? "08:00", 45), title: subj?.name ?? "שיעור", subjectTempId: subj?.tempId ?? null }];
                  })
                }
              >
                <Plus className="h-4 w-4" /> הוספת שיעור
              </Button>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <StepTitle title="כמה זמן יש לך ללמוד?" subtitle="המאמן לעולם לא יתכנן יותר מהזמן שהגדרת. 0 = יום מנוחה." />
              <div className="space-y-3">
                {dict.weekdays.map((d, i) => (
                  <div key={d} className="flex items-center gap-3">
                    <span className="w-14 text-sm">{d}</span>
                    <input
                      type="range"
                      min={0}
                      max={240}
                      step={15}
                      value={availability[i]}
                      onChange={(e) => setAvailability((a) => a.map((x, j) => (j === i ? Number(e.target.value) : x)))}
                      className="flex-1 accent-[var(--primary)]"
                      aria-label={`דקות למידה ביום ${d}`}
                    />
                    <span className="w-16 text-end text-sm tabular-nums text-fg-muted">{availability[i] ? `${availability[i]} דק׳` : "מנוחה"}</span>
                  </div>
                ))}
              </div>
              <Field label="יעד יומי (דקות)" htmlFor="goal" hint="יעד ריאלי שקל לעמוד בו עדיף על יעד שאפתני.">
                <NumberInput id="goal" min={5} max={600} value={dailyGoal} onChange={setDailyGoal} />
              </Field>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-5">
              <StepTitle title="יעדים ותזכורות" subtitle="ככה המאמן יבין מה חשוב לך." />
              <Field label="מה היעדים שלך?" htmlFor="goals" hint="למשל: לשפר את הציון במתמטיקה ל-90, להתכונן ל-SAT באביב.">
                <Textarea id="goals" value={goals} onChange={(e) => setGoals(e.target.value)} />
              </Field>
              <Field label="איך את/ה הכי אוהב/ת ללמוד?" htmlFor="style" hint={dict.common.optional}>
                <Input id="style" value={style} onChange={(e) => setStyle(e.target.value)} placeholder="דוגמאות, תרשימים, הסברים קצרים…" />
              </Field>
              <Field label="שעת תזכורת יומית" htmlFor="rem">
                <Input id="rem" type="time" value={reminder} onChange={(e) => setReminder(e.target.value)} className="max-w-40" />
              </Field>
              <Switch checked={scroly} onChange={setScroly} label="Scroll to Learn" description="תזכורות להחליף חלק מהגלילה ברשתות בהפסקות למידה קצרות." />
            </div>
          )}

          {error && <Alert tone="danger" title={error} className="mt-5" />}
        </div>

        <div className="mt-6 flex items-center justify-between">
          <Button variant="ghost" onClick={() => go(step - 1)} disabled={step === 0}>
            <ArrowRight className="h-4 w-4 rtl:rotate-0 ltr:rotate-180" /> {dict.common.back}
          </Button>
          <div className="flex gap-2">
            {step > 0 && step < STEPS.length - 1 && (
              <Button variant="ghost" onClick={() => go(step + 1)}>
                {dict.common.skip}
              </Button>
            )}
            {step < STEPS.length - 1 ? (
              <Button onClick={() => go(step + 1)}>
                {dict.common.next} <ArrowLeft className="h-4 w-4 ltr:rotate-180" />
              </Button>
            ) : (
              <Button onClick={finish} loading={saving}>
                <Sparkles className="h-4 w-4" /> בניית התוכנית שלי
              </Button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function StepTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-2">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="text-fg-muted text-sm mt-1">{subtitle}</p>
    </div>
  );
}

function SubjectTopicsEditor({ subject, onChange, onRemove }: { subject: Subj; onChange: (s: Subj) => void; onRemove: () => void }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const parts = draft
      .split(/[,\n]/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (parts.length) onChange({ ...subject, topics: [...new Set([...subject.topics, ...parts])] });
    setDraft("");
  };
  return (
    <div className="rounded-xl border border-border p-3.5">
      <div className="flex items-center justify-between mb-2">
        <span className="flex items-center gap-2 font-medium text-sm">
          <span className="h-3 w-3 rounded-full" style={{ background: colorOf(subject.color) }} />
          {subject.name}
        </span>
        <button onClick={onRemove} className="text-fg-subtle hover:text-danger" aria-label={`הסרת ${subject.name}`}>
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {subject.topics.map((t, i) => (
          <Badge key={i} tone="primary">
            {t}
            <button onClick={() => onChange({ ...subject, topics: subject.topics.filter((_, j) => j !== i) })} aria-label={`הסרת ${t}`}>
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
      </div>
      <div className="flex gap-2">
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={add} onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && (e.preventDefault(), add())} aria-label={`נושאים ב${subject.name}`} placeholder="נושאים (מופרדים בפסיק)" className="h-9" />
        <Button size="sm" variant="secondary" onClick={add}>
          הוספה
        </Button>
      </div>
    </div>
  );
}

function addMinutes(t: string, m: number) {
  const [h, mm] = t.split(":").map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + mm + m);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
