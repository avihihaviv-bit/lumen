"use client";
import { NumberInput } from "@/components/ui/number-input";
import { useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, Switch } from "@/components/ui/form";
import { Tabs } from "@/components/ui/tabs";
import { Alert } from "@/components/ui/misc";
import { FilePicker, type PickedFile } from "@/components/ui/file-picker";
import { useI18n } from "@/components/providers/i18n";
import { cn } from "@/lib/cn";
import { createManualQuiz, createPractice } from "@/server/actions/practice";

type Opt = { id: string; name: string; subjectId?: string };
type QType = "mcq" | "tf" | "numeric" | "open";
const isId = (s: string | null) => !!s && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

export function NewPractice({ subjects, topics, aiReady }: { subjects: Opt[]; topics: Opt[]; aiReady: boolean }) {
  const sp = useSearchParams();
  const [tab, setTab] = useState<"gen" | "manual">(sp.get("tab") === "manual" ? "manual" : "gen");
  return (
    <div className="max-w-3xl">
      <Tabs
        value={tab}
        onChange={setTab}
        className="mb-5"
        items={[
          { value: "gen", label: "יצירה אוטומטית" },
          { value: "manual", label: "בוחן ידני" },
        ]}
      />
      {tab === "gen" ? <Generator subjects={subjects} topics={topics} aiReady={aiReady} /> : <ManualBuilder subjects={subjects} topics={topics} />}
    </div>
  );
}

function Generator({ subjects, topics, aiReady }: { subjects: Opt[]; topics: Opt[]; aiReady: boolean }) {
  const sp = useSearchParams();
  const router = useRouter();
  const { dict } = useI18n();
  const preTopic = isId(sp.get("topic")) ? sp.get("topic")! : "";
  // An exam in the plan or in the schedule sends exactly its own topics.
  const preTopics = [...new Set([preTopic, ...(sp.get("topics") ?? "").split(",")])].filter((id) => topics.some((t) => t.id === id)).slice(0, 30);
  const preSubject = isId(sp.get("subject")) ? sp.get("subject")! : topics.find((t) => t.id === preTopic)?.subjectId ?? "";
  const [mode, setMode] = useState<"practice" | "exam">(sp.get("mode") === "exam" ? "exam" : "practice");
  const [subjectId, setSubjectId] = useState(preSubject);
  const [topicIds, setTopicIds] = useState<string[]>(preTopics);
  const [difficulty, setDifficulty] = useState<string>(["easy", "medium", "hard", "exam", "mixed"].includes(sp.get("difficulty") ?? "") ? sp.get("difficulty")! : mode === "exam" ? "exam" : "medium");
  const [count, setCount] = useState(Math.min(40, Math.max(0, Math.round(Number(sp.get("count")) || 0))) || (sp.get("mode") === "exam" ? 15 : 8));
  const [types, setTypes] = useState<QType[]>(["mcq", "numeric", "open"]);
  const [timeLimit, setTimeLimit] = useState(30);
  const [adaptive, setAdaptive] = useState(sp.get("adaptive") === "1");
  const [source, setSource] = useState<"ai" | "cards">(sp.get("source") === "cards" || !aiReady ? "cards" : "ai");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const subjTopics = topics.filter((t) => !subjectId || t.subjectId === subjectId);
  // Each mode remembers its own difficulty, so a look at the exam doesn't change the practice.
  const kept = useRef<Record<string, string>>({ practice: mode === "practice" ? difficulty : "medium", exam: mode === "exam" ? difficulty : "exam" });
  const changeMode = (m: "practice" | "exam") => {
    if (m === mode) return;
    kept.current[mode] = difficulty;
    setDifficulty(kept.current[m]);
    setMode(m);
  };
  const toggleType = (t: QType) => setTypes((s) => (s.includes(t) ? (s.length > 1 ? s.filter((x) => x !== t) : s) : [...s, t]));

  const start = async () => {
    setLoading(true);
    setError(null);
    const r = await createPractice({
      mode,
      subjectId: subjectId || null,
      topicIds,
      difficulty: difficulty as "medium",
      count,
      types,
      timeLimitMin: mode === "exam" ? timeLimit : null,
      source,
      adaptive: mode === "practice" && adaptive,
      text: text || undefined,
      files,
    });
    if (!r.ok) {
      setLoading(false);
      return setError(r.error);
    }
    router.push(`/practice/attempt/${r.data.attemptId}${r.data.adaptiveCount ? `?n=${r.data.adaptiveCount}` : ""}`);
  };

  return (
    <div className="card p-5 sm:p-6 space-y-5">
      {error && <Alert tone="danger" title={error} />}
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["practice", "תרגול", "משוב והסבר אחרי כל שאלה"],
            ["exam", "סימולציית מבחן", "טיימר, ניווט, תשובות רק בסוף"],
          ] as const
        ).map(([v, title, body]) => (
          <button key={v} type="button" onClick={() => changeMode(v)} className={cn("rounded-xl border-2 p-4 text-start transition-all", mode === v ? "border-primary bg-primary-soft" : "border-border hover:border-border-strong")} aria-pressed={mode === v}>
            <div className="font-semibold">{title}</div>
            <div className="text-xs text-fg-muted mt-0.5">{body}</div>
          </button>
        ))}
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="מקור השאלות">
          <Select value={source} onChange={(e) => setSource(e.target.value as "ai")}>
            <option value="ai" disabled={!aiReady}>
              יצירה עם AI{!aiReady ? " (לא מוגדר)" : ""}
            </option>
            <option value="cards">מתוך הכרטיסיות שלי</option>
          </Select>
        </Field>
        <Field label="מקצוע">
          <Select value={subjectId} onChange={(e) => (setSubjectId(e.target.value), setTopicIds([]))}>
            <option value="">—</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {subjTopics.length > 0 && (
        <div>
          <div className="text-sm font-medium mb-2">נושאים {topicIds.length ? `(${topicIds.length})` : "(ללא בחירה = כל נושאי המקצוע)"}</div>
          <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto scrollbar-thin">
            {subjTopics.map((t) => {
              const on = topicIds.includes(t.id);
              return (
                <button key={t.id} type="button" onClick={() => setTopicIds((s) => (on ? s.filter((x) => x !== t.id) : [...s, t.id]))} className={cn("flex items-center gap-1 rounded-full border px-3 py-2 sm:py-1 text-sm", on ? "border-primary bg-primary-soft text-primary" : "border-border")} aria-pressed={on}>
                  {on && <Check className="h-3.5 w-3.5" />}
                  {t.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {source === "ai" && (
        <>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="רמת קושי">
              <Select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} disabled={adaptive && mode === "practice"}>
                <option value="easy">{dict.difficulty.easy}</option>
                <option value="medium">{dict.difficulty.medium}</option>
                <option value="hard">{dict.difficulty.hard}</option>
                <option value="exam">{dict.difficulty.exam}</option>
                <option value="mixed">מעורב</option>
              </Select>
            </Field>
            <div>
              <div className="text-sm font-medium mb-1.5">סוגי שאלות</div>
              <div className="flex flex-wrap gap-1.5">
                {(["mcq", "tf", "numeric", "open"] as QType[]).map((t) => (
                  <button key={t} type="button" onClick={() => toggleType(t)} className={cn("rounded-lg border px-2.5 py-1.5 text-xs", types.includes(t) ? "border-primary bg-primary-soft text-primary" : "border-border")} aria-pressed={types.includes(t)}>
                    {dict.questionTypes[t]}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {mode === "practice" && <Switch checked={adaptive} onChange={setAdaptive} label="תרגול אדפטיבי" description="השאלה הבאה נבחרת לפי ההצלחה בשאלות הקודמות." />}
        </>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="מספר שאלות">
          <NumberInput min={1} max={40} value={count} onChange={setCount} />
        </Field>
        {mode === "exam" && (
          <Field label="מגבלת זמן (דקות)">
            <NumberInput min={1} max={300} value={timeLimit} onChange={setTimeLimit} />
          </Field>
        )}
      </div>

      {source === "ai" && (
        <details className="rounded-xl border border-border p-4">
          <summary className="cursor-pointer text-sm font-medium">שאלות מתוך חומר שלי (אופציונלי)</summary>
          <div className="mt-3 space-y-3">
            <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={60000} aria-label="חומר לשאלות" placeholder="הדביקו סיכום, דף עבודה או טקסט — השאלות יתבססו עליו." className="min-h-28" dir="auto" />
            <FilePicker files={files} onChange={setFiles} />
          </div>
        </details>
      )}

      <Button size="lg" className="w-full" onClick={start} loading={loading}>
        <Sparkles className="h-4 w-4" /> {loading ? (source === "ai" ? "יוצר שאלות… (עד דקה)" : "מכין…") : "התחלה"}
      </Button>
    </div>
  );
}

type MQ = { type: QType; prompt: string; options: string[]; answer: string; explanation: string };

function ManualBuilder({ subjects, topics }: { subjects: Opt[]; topics: Opt[] }) {
  const router = useRouter();
  const { dict } = useI18n();
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<"practice" | "exam">("practice");
  const [subjectId, setSubjectId] = useState("");
  const [topicId, setTopicId] = useState("");
  const [qs, setQs] = useState<MQ[]>([{ type: "mcq", prompt: "", options: ["", "", "", ""], answer: "0", explanation: "" }]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const upd = (i: number, p: Partial<MQ>) => setQs((s) => s.map((q, j) => (j === i ? { ...q, ...p } : q)));

  const save = async () => {
    setLoading(true);
    setError(null);
    const r = await createManualQuiz({ title, mode, subjectId: subjectId || null, topicId: topicId || null, timeLimitMin: mode === "exam" ? Math.max(5, qs.length * 2) : null, questions: qs });
    if (!r.ok) {
      setLoading(false);
      const at = Object.keys(r.fieldErrors ?? {})[0]?.match(/^questions\.(\d+)/);
      return setError(at ? `שאלה ${Number(at[1]) + 1}: ${r.error}` : r.error);
    }
    router.push(`/practice/attempt/${r.data.attemptId}`);
  };

  return (
    <div className="space-y-4">
      <div className="card p-5 space-y-4">
        {error && <Alert tone="danger" title={error} />}
        <Field label="כותרת הבוחן">
          <Input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="מצב">
            <Select value={mode} onChange={(e) => setMode(e.target.value as "practice")}>
              <option value="practice">תרגול</option>
              <option value="exam">מבחן</option>
            </Select>
          </Field>
          <Field label="מקצוע">
            <Select value={subjectId} onChange={(e) => (setSubjectId(e.target.value), setTopicId(""))}>
              <option value="">—</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="נושא">
            <Select value={topicId} onChange={(e) => setTopicId(e.target.value)}>
              <option value="">—</option>
              {topics
                .filter((t) => !subjectId || t.subjectId === subjectId)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </Select>
          </Field>
        </div>
      </div>
      {qs.map((q, i) => (
        <div key={i} className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sm">שאלה {i + 1}</span>
            <div className="flex items-center gap-2">
              <Select value={q.type} onChange={(e) => upd(i, { type: e.target.value as QType, answer: e.target.value === "mcq" ? "0" : e.target.value === "tf" ? "true" : "", options: e.target.value === "mcq" ? ["", "", "", ""] : [] })} className="h-8 w-auto text-xs" aria-label={`סוג שאלה ${i + 1}`}>
                {(["mcq", "tf", "numeric", "open"] as QType[]).map((t) => (
                  <option key={t} value={t}>
                    {dict.questionTypes[t]}
                  </option>
                ))}
              </Select>
              {qs.length > 1 && (
                <button onClick={() => setQs((s) => s.filter((_, j) => j !== i))} type="button" className="p-1.5 text-fg-subtle hover:text-danger" aria-label={`הסרת שאלה ${i + 1}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
          <Textarea value={q.prompt} onChange={(e) => upd(i, { prompt: e.target.value })} aria-label={`נוסח שאלה ${i + 1}`} placeholder="נוסח השאלה" className="min-h-20" dir="auto" />
          {q.type === "mcq" &&
            q.options.map((o, j) => (
              <div key={j} className="flex items-center gap-2">
                <input type="radio" name={`ans-${i}`} checked={q.answer === String(j)} onChange={() => upd(i, { answer: String(j) })} className="accent-[var(--primary)]" aria-label={`אפשרות ${j + 1} נכונה`} />
                <Input value={o} onChange={(e) => upd(i, { options: q.options.map((x, k) => (k === j ? e.target.value : x)) })} aria-label={`אפשרות ${j + 1}`} placeholder={`אפשרות ${j + 1}`} className="h-9" dir="auto" />
              </div>
            ))}
          {q.type === "tf" && (
            <Select aria-label="התשובה הנכונה" value={q.answer} onChange={(e) => upd(i, { answer: e.target.value })}>
              <option value="true">נכון</option>
              <option value="false">לא נכון</option>
            </Select>
          )}
          {(q.type === "numeric" || q.type === "open") && <Input value={q.answer} onChange={(e) => upd(i, { answer: e.target.value })} aria-label="התשובה הנכונה" placeholder={q.type === "numeric" ? "התשובה המספרית" : "תשובה לדוגמה"} dir="auto" />}
          <Input value={q.explanation} onChange={(e) => upd(i, { explanation: e.target.value })} aria-label="הסבר" placeholder="הסבר (אופציונלי)" dir="auto" />
        </div>
      ))}
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => setQs((s) => [...s, { type: "mcq", prompt: "", options: ["", "", "", ""], answer: "0", explanation: "" }])}>
          <Plus className="h-4 w-4" /> שאלה נוספת
        </Button>
        <Button onClick={save} loading={loading}>
          שמירה והתחלה
        </Button>
      </div>
    </div>
  );
}
