"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronLeft, ChevronRight, Clock, Flag, Lightbulb, MessageCircle, Sparkles, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form";
import { Alert, Badge, Progress } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { Markdown } from "@/components/markdown";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/components/providers/i18n";
import { cn } from "@/lib/cn";
import { nextDifficulty, type Difficulty } from "@/lib/domain/mastery";
import { checkAnswer, saveAnswer, selfGrade, serveQuestion, similarQuestion, submitQuiz, type PublicQuestion } from "@/server/actions/practice";

export type RunnerAnswer = { questionId: string; response: string | null; flagged: boolean; timeSpentSec: number; graded: boolean };

type Feedback = {
  isCorrect: boolean | null;
  score: number | null;
  needsSelfGrade: boolean;
  feedback: string;
  explanation: string;
  correctAnswer: string;
  mistakeType: string | null;
};

export function QuizRunner(props: {
  attemptId: string;
  title: string;
  mode: "practice" | "exam";
  adaptive: boolean;
  adaptiveCount: number;
  timeLimitSec: number | null;
  startedAt: string;
  questions: PublicQuestion[];
  answers: RunnerAnswer[];
  aiReady: boolean;
}) {
  return props.mode === "exam" ? <ExamRunner {...props} /> : <PracticeRunner {...props} />;
}

// ───────────────────────── Shared input ─────────────────────────
/** The longest a single question can count for; a tab left open overnight isn't study time. */
const MAX_SEC = 3600;

/** Arrow keys move between the answers, as in any group of options. */
function pickByArrow(e: React.KeyboardEvent<HTMLElement>, values: string[], at: number, pick: (v: string) => void) {
  const step = { ArrowDown: 1, ArrowUp: -1, ArrowLeft: 1, ArrowRight: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const n = (at + step + values.length) % values.length;
  pick(values[n]);
  (e.currentTarget.parentElement?.children[n] as HTMLElement | undefined)?.focus();
}

function AnswerInput({ q, value, onChange, onEnter, disabled, correct }: { q: PublicQuestion; value: string; onChange: (v: string) => void; onEnter?: () => void; disabled?: boolean; correct?: string | null }) {
  if (q.type === "mcq")
    return (
      <div className="space-y-2" role="radiogroup" aria-label="תשובות">
        {q.options.map((o, i) => {
          const selected = value === String(i);
          const isRight = correct != null && String(i) === correct;
          const isWrongPick = correct != null && selected && !isRight;
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected || (value === "" && i === 0) ? 0 : -1}
              onKeyDown={(e) => pickByArrow(e, q.options.map((_, k) => String(k)), i, onChange)}
              disabled={disabled}
              onClick={() => onChange(String(i))}
              className={cn(
                "flex w-full items-start gap-3 rounded-xl border-2 px-4 py-3 text-start text-sm transition-all",
                isRight ? "border-success bg-success-soft" : isWrongPick ? "border-danger bg-danger-soft" : selected ? "border-primary bg-primary-soft" : "border-border hover:border-border-strong",
                disabled && !isRight && !isWrongPick && "opacity-70",
              )}
            >
              <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs font-semibold", selected ? "border-primary bg-primary text-primary-fg" : "border-border-strong")}>
                {String.fromCharCode(1488 + i)}
              </span>
              <span className="flex-1" dir="auto">
                {o}
              </span>
              {isRight && <CheckCircle2 className="h-5 w-5 text-success shrink-0" />}
              {isWrongPick && <XCircle className="h-5 w-5 text-danger shrink-0" />}
            </button>
          );
        })}
      </div>
    );
  if (q.type === "tf")
    return (
      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="תשובות">
        {[
          ["true", "נכון"],
          ["false", "לא נכון"],
        ].map(([v, label], i) => {
          const selected = value === v;
          const isRight = correct != null && v === correct;
          const isWrongPick = correct != null && selected && !isRight;
          return (
            <button
              key={v}
              disabled={disabled}
              type="button"
              onClick={() => onChange(v)}
              role="radio"
              aria-checked={selected}
              tabIndex={selected || (value === "" && i === 0) ? 0 : -1}
              onKeyDown={(e) => pickByArrow(e, ["true", "false"], i, onChange)}
              className={cn(
                "rounded-xl border-2 py-4 font-semibold transition-all",
                isRight ? "border-success bg-success-soft text-success" : isWrongPick ? "border-danger bg-danger-soft text-danger" : selected ? "border-primary bg-primary-soft text-primary" : "border-border hover:border-border-strong",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
    );
  if (q.type === "numeric")
    return <Input dir="ltr"  value={value} disabled={disabled} maxLength={200} onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && onEnter?.()} onChange={(e) => onChange(e.target.value)} placeholder="התשובה המספרית (אפשר גם שבר כמו 3/4)" className="text-lg h-12" aria-label="תשובה" />;
  return <Textarea value={value} maxLength={8000} disabled={disabled} onChange={(e) => onChange(e.target.value)} placeholder="כתבו את התשובה המלאה, כולל הדרך…" className="min-h-36" dir="auto" aria-label="תשובה" />;
}

function QuestionHeader({ q, index, total }: { q: PublicQuestion; index: number; total: number }) {
  const { dict } = useI18n();
  return (
    <div className="flex flex-wrap items-center gap-2 mb-4">
      <span className="text-sm font-semibold text-fg-muted">
        שאלה {index + 1}
        {total ? ` מתוך ${total}` : ""}
      </span>
      <Badge>{dict.questionTypes[q.type as keyof typeof dict.questionTypes] ?? q.type}</Badge>
      <Badge tone={q.difficulty === "easy" ? "success" : q.difficulty === "medium" ? "primary" : "warning"}>{dict.difficulty[q.difficulty as keyof typeof dict.difficulty] ?? q.difficulty}</Badge>
      {q.topicLabel && <Badge tone="accent">{q.topicLabel}</Badge>}
    </div>
  );
}

function correctText(q: PublicQuestion, answer: string) {
  if (q.type === "mcq") return q.options[Number(answer)] ?? answer;
  if (q.type === "tf") return answer === "true" ? "נכון" : "לא נכון";
  return answer;
}

// ───────────────────────── Practice ─────────────────────────
function PracticeRunner({ attemptId, title, adaptive, adaptiveCount, questions: initialQs, answers: initialAnswers, aiReady }: Parameters<typeof QuizRunner>[0]) {
  const router = useRouter();
  const toast = useToast();
  const { dict } = useI18n();
  const [questions, setQuestions] = useState(initialQs);
  const answeredIds = useMemo(() => new Set(initialAnswers.filter((a) => a.graded).map((a) => a.questionId)), [initialAnswers]);
  const [results, setResults] = useState<boolean[]>([]);
  const [answeredNow, setAnsweredNow] = useState<string[]>([]);
  const [served, setServed] = useState<string[]>(() => initialAnswers.map((a) => a.questionId));
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [fb, setFb] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [similarLoading, setSimilarLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const sending = useRef(false);
  const shownAt = useRef(Date.now());
  const target = adaptive ? adaptiveCount : questions.length;
  const doneCount = results.length + answeredIds.size;

  const pickNext = useCallback(
    (diff: Difficulty, servedIds: string[]) => {
      const remaining = questions.filter((q) => !servedIds.includes(q.id) && !answeredIds.has(q.id));
      if (!adaptive) return remaining.sort((a, b) => a.position - b.position)[0] ?? null;
      const order: Difficulty[] = ["easy", "medium", "hard", "exam"];
      const idx = order.indexOf(diff);
      const byDistance = [...remaining].sort((a, b) => Math.abs(order.indexOf(a.difficulty as Difficulty) - idx) - Math.abs(order.indexOf(b.difficulty as Difficulty) - idx));
      return byDistance[0] ?? null;
    },
    [questions, adaptive, answeredIds],
  );

  const submit = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    setSubmitting(true);
    const r = await submitQuiz({ attemptId });
    if (!r.ok) {
      sending.current = false;
      setSubmitting(false);
      setFailed(true);
      return toast({ tone: "error", title: r.error });
    }
    router.push(`/practice/report/${attemptId}`);
  }, [attemptId, router, toast]);
  const finishEarly = () => {
    const left = Math.max(0, target - doneCount);
    if (left && !confirm(adaptive ? "לסיים את התרגול עכשיו?" : `נשארו ${left === 1 ? "שאלה אחת" : `${left} שאלות`} בלי תשובה, והן ייספרו כלא נכונות. לסיים?`)) return;
    void submit();
  };

  const goNext = useCallback(
    async (diff: Difficulty, servedIds: string[], completed: number) => {
      if (completed >= target) return submit();
      // Resume an already-served, unanswered question first.
      const pending = servedIds.find((id) => !answeredIds.has(id) && !answeredNow.includes(id) && questions.some((q) => q.id === id));
      const next = pending ? questions.find((q) => q.id === pending)! : pickNext(diff, servedIds);
      if (!next) return submit();
      setCurrentId(next.id);
      setValue("");
      setFb(null);
      shownAt.current = Date.now();
      if (!servedIds.includes(next.id)) {
        setServed([...servedIds, next.id]);
        void serveQuestion({ attemptId, questionId: next.id });
      }
    },
    [target, submit, pickNext, attemptId, answeredIds, answeredNow, questions],
  );

  useEffect(() => {
    void goNext(difficulty, served, doneCount);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const q = questions.find((x) => x.id === currentId) ?? null;

  const check = async () => {
    if (!q || !value.trim() || busy || fb) return;
    setBusy(true);
    const r = await checkAnswer({ attemptId, questionId: q.id, response: value, timeSpentSec: Math.min(MAX_SEC, Math.round((Date.now() - shownAt.current) / 1000)) });
    setBusy(false);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    setFb(r.data);
    if (r.data.isCorrect !== null) recordResult(r.data.isCorrect);
  };

  const recordResult = (ok: boolean) => {
    const res = [...results, ok];
    setResults(res);
    if (q) setAnsweredNow((ids) => [...ids, q.id]);
    if (adaptive) setDifficulty((d) => nextDifficulty(d, res));
  };

  const doSelfGrade = async (score: 0 | 0.5 | 1) => {
    if (!q || busy) return;
    setBusy(true);
    const r = await selfGrade({ attemptId, questionId: q.id, score });
    setBusy(false);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    setFb((f) => (f ? { ...f, needsSelfGrade: false, score, isCorrect: score >= 0.6 } : f));
    recordResult(score >= 0.6);
  };

  const askSimilar = async () => {
    if (!q || similarLoading) return;
    setSimilarLoading(true);
    const r = await similarQuestion({ attemptId, questionId: q.id });
    setSimilarLoading(false);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    setQuestions((qs) => [...qs, r.data]);
    setServed((s) => [...s, r.data.id]);
    setCurrentId(r.data.id);
    setValue("");
    setFb(null);
    shownAt.current = Date.now();
  };

  if (!q)
    return (
      <div className="card p-10 text-center">
        <p className="text-fg-muted">{submitting ? "מכין את הדוח…" : failed ? "הדוח עוד לא נשלח. התשובות שמורות." : "טוען…"}</p>
        {failed && !submitting && (
          <Button className="mt-4" onClick={submit}>
            לנסות שוב
          </Button>
        )}
      </div>
    );

  const graded = fb && !fb.needsSelfGrade;
  const wrong = graded && fb!.isCorrect === false;

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-bold truncate">{title}</h1>
          {adaptive && <p className="text-xs text-fg-muted">אדפטיבי — רמת הקושי משתנה לפי התשובות שלך · כעת: {dict.difficulty[difficulty]}</p>}
        </div>
        <span className="text-sm text-fg-muted tabular-nums shrink-0">
          {Math.min(doneCount + (graded ? 0 : 1), target)}/{target}
        </span>
      </div>
      <Progress value={(doneCount / Math.max(1, target)) * 100} className="mb-5" label="התקדמות" />

      <div className="card p-5 sm:p-7 animate-fade-in" key={q.id}>
        <QuestionHeader q={q} index={Math.min(doneCount, target - 1)} total={target} />
        <Markdown text={q.prompt} className="mb-5 text-base" />
        <AnswerInput q={q} value={value} onChange={setValue} onEnter={check} disabled={!!fb || busy} correct={graded && (q.type === "mcq" || q.type === "tf") ? fb!.correctAnswer : null} />

        {fb && (
          <div className="mt-5 space-y-3 animate-fade-in">
            {fb.needsSelfGrade ? (
              <div className="rounded-xl border border-border bg-subtle p-4">
                <p className="text-sm font-semibold mb-2">תשובה לדוגמה:</p>
                <Markdown text={fb.correctAnswer} />
                {fb.explanation && <Markdown text={fb.explanation} className="mt-2 text-fg-muted" />}
                <p className="mt-4 text-sm font-medium">השוו לתשובה שלכם — עד כמה צדקתם?</p>
                <p className="text-xs text-fg-muted mb-3">{aiReady ? "בדיקת ה-AI לא הצליחה הפעם, ולכן הדירוג ידני." : "בדיקה אוטומטית של שאלות פתוחות דורשת AI. דרגו בכנות — זה משפיע על התוכנית שלכם."}</p>
                <div className="grid grid-cols-3 gap-2">
                  <Button variant="secondary" disabled={busy} onClick={() => doSelfGrade(0)}>לא ידעתי</Button>
                  <Button variant="secondary" disabled={busy} onClick={() => doSelfGrade(0.5)}>חלקית</Button>
                  <Button variant="secondary" disabled={busy} onClick={() => doSelfGrade(1)}>צדקתי</Button>
                </div>
              </div>
            ) : (
              <>
                <div role="status" className={cn("flex items-center gap-2 rounded-xl px-4 py-3 font-semibold", fb.isCorrect ? "bg-success-soft text-success" : "bg-danger-soft text-danger")}>
                  {fb.isCorrect ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
                  {fb.isCorrect ? (fb.score !== null && fb.score < 1 ? `נכון ברובו (${Math.round(fb.score * 100)}%)` : "נכון!") : "לא מדויק"}
                  {wrong && fb.mistakeType && <span className="ms-auto text-xs font-normal">סוג הטעות (הערכה): {dict.mistakes[fb.mistakeType as keyof typeof dict.mistakes]}</span>}
                </div>
                {!fb.isCorrect && (q.type === "numeric" || q.type === "open") && (
                  <div className="rounded-xl bg-subtle p-4 text-sm">
                    <span className="font-semibold">התשובה הנכונה: </span>
                    <span dir="auto">{correctText(q, fb.correctAnswer)}</span>
                  </div>
                )}
                {fb.feedback && (
                  <div className="rounded-xl border border-primary/30 bg-primary-soft/40 p-4">
                    <p className="text-sm font-semibold mb-1 flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4 text-primary" /> משוב
                    </p>
                    <Markdown text={fb.feedback} />
                  </div>
                )}
                {fb.explanation && (
                  <div className="rounded-xl border border-border p-4">
                    <p className="text-sm font-semibold mb-1 flex items-center gap-1.5">
                      <Lightbulb className="h-4 w-4 text-warning" /> הסבר
                    </p>
                    <Markdown text={fb.explanation} />
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-2">
          {!fb ? (
            <Button onClick={check} loading={busy} disabled={!value.trim()} size="lg">
              בדיקה
            </Button>
          ) : graded ? (
            <>
              <Button size="lg" onClick={() => goNext(difficulty, served, doneCount)} loading={submitting} disabled={similarLoading}>
                {doneCount >= target ? "סיום וקבלת דוח" : "לשאלה הבאה"} <ChevronLeft className="h-4 w-4 ltr:rotate-180" />
              </Button>
              {wrong && aiReady && (
                <Button variant="soft" onClick={askSimilar} loading={similarLoading}>
                  <Sparkles className="h-4 w-4" /> תרגיל דומה
                </Button>
              )}
              {wrong && (
                <Link href={`/tutor?q=${encodeURIComponent(`לא הבנתי את השאלה הבאה, תוכל להסביר בדרך אחרת? \n\n${q.prompt}`)}&mode=steps`} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm text-fg-muted hover:bg-subtle">
                  <MessageCircle className="h-4 w-4" /> הסבר מהמורה
                </Link>
              )}
            </>
          ) : null}
          <span className="flex-1" />
          <button type="button" onClick={finishEarly} className="hit text-xs text-fg-muted hover:text-fg" disabled={submitting}>
            סיום מוקדם
          </button>
        </div>
      </div>
    </div>
  );
}

// ───────────────────────── Exam ─────────────────────────
function ExamRunner({ attemptId, title, timeLimitSec, startedAt, questions, answers: initial }: Parameters<typeof QuizRunner>[0]) {
  const router = useRouter();
  const toast = useToast();
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, RunnerAnswer>>(() => Object.fromEntries(initial.map((a) => [a.questionId, a])));
  // The clock starts in the browser: the time on the server is already a moment ago.
  const [now, setNow] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const visibleSince = useRef(Date.now());
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  // Answers that still have to reach the server.
  const unsaved = useRef(new Map<string, RunnerAnswer>());
  const sending = useRef(false);
  const autoTry = useRef(0);
  const deadline = timeLimitSec ? Date.parse(startedAt) + timeLimitSec * 1000 : null;
  const remaining = deadline ? (now === null ? timeLimitSec! : Math.max(0, Math.round((deadline - now) / 1000))) : null;
  const q = questions[idx];

  useEffect(() => {
    setNow(Date.now());
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);

  const persist = useCallback(
    (a: RunnerAnswer, immediate = false) => {
      clearTimeout(timers.current[a.questionId]);
      unsaved.current.set(a.questionId, a);
      const run = async () => {
        const r = await saveAnswer({ attemptId, questionId: a.questionId, response: a.response, timeSpentSec: Math.min(MAX_SEC, a.timeSpentSec), flagged: a.flagged });
        if (r.ok && unsaved.current.get(a.questionId) === a) unsaved.current.delete(a.questionId);
        if (!r.ok) setSaveError(true);
        else if (!unsaved.current.size) setSaveError(false);
      };
      if (immediate) return run();
      timers.current[a.questionId] = setTimeout(run, 600);
    },
    [attemptId],
  );

  // What didn't get through is sent again when the connection is back, and every few seconds until then.
  const flush = useCallback(async () => {
    await Promise.all([...unsaved.current.values()].map((a) => persist(a, true)));
    return unsaved.current.size === 0;
  }, [persist]);
  useEffect(() => {
    if (!saveError) return;
    const again = () => void flush();
    const i = setInterval(again, 8000);
    window.addEventListener("online", again);
    return () => {
      clearInterval(i);
      window.removeEventListener("online", again);
    };
  }, [saveError, flush]);
  // The last words typed must not wait for the short delay when the page is hidden or closed.
  useEffect(() => {
    const now = () => document.visibilityState === "hidden" && unsaved.current.size > 0 && void flush();
    document.addEventListener("visibilitychange", now);
    window.addEventListener("pagehide", now);
    return () => {
      document.removeEventListener("visibilitychange", now);
      window.removeEventListener("pagehide", now);
    };
  }, [flush]);

  const accumulateTime = useCallback(() => {
    const cur = questions[idx];
    if (!cur) return null;
    const spent = Math.round((Date.now() - visibleSince.current) / 1000);
    visibleSince.current = Date.now();
    const prev = answers[cur.id] ?? { questionId: cur.id, response: null, flagged: false, timeSpentSec: 0, graded: false };
    const next = { ...prev, timeSpentSec: prev.timeSpentSec + spent };
    setAnswers((s) => ({ ...s, [cur.id]: next }));
    return next;
  }, [answers, idx, questions]);

  const go = (i: number) => {
    const a = accumulateTime();
    if (a) void persist(a, true);
    setIdx(Math.max(0, Math.min(questions.length - 1, i)));
  };

  const update = (patch: Partial<RunnerAnswer>) => {
    const prev = answers[q.id] ?? { questionId: q.id, response: null, flagged: false, timeSpentSec: 0, graded: false };
    const next = { ...prev, ...patch };
    setAnswers((s) => ({ ...s, [q.id]: next }));
    void persist(next, patch.flagged !== undefined);
  };

  const doSubmit = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    setSubmitting(true);
    const a = accumulateTime();
    if (a) unsaved.current.set(a.questionId, a);
    // Every answer has to be saved first: after the exam is handed in nothing can be added.
    const saved = await flush();
    const r = saved ? await submitQuiz({ attemptId }) : { ok: false as const, error: "חלק מהתשובות עוד לא נשמרו, ולכן המבחן לא הוגש. בדקו את החיבור ונסו שוב." };
    if (!r.ok) {
      sending.current = false;
      setSubmitting(false);
      return toast({ tone: "error", title: r.error });
    }
    router.push(`/practice/report/${attemptId}`);
  }, [accumulateTime, flush, attemptId, router, toast]);

  useEffect(() => {
    if (remaining !== 0 || submitting || now === null || now < autoTry.current) return;
    if (!autoTry.current) toast({ tone: "info", title: "הזמן נגמר. המבחן מוגש" });
    autoTry.current = Date.now() + 10_000;
    void doSubmit();
  }, [remaining, submitting, now, doSubmit, toast]);

  const answeredCount = questions.filter((x) => answers[x.id]?.response?.trim()).length;
  const flagged = questions.filter((x) => answers[x.id]?.flagged);
  const fmt = (s: number) => [...(s >= 3600 ? [Math.floor(s / 3600)] : []), Math.floor((s % 3600) / 60), s % 60].map((x) => String(x).padStart(2, "0")).join(":");
  const cur = answers[q.id];

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
      <div>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h1 className="font-bold truncate">{title}</h1>
          {remaining !== null && (
            <span className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold tabular-nums", remaining < 300 ? "bg-danger-soft text-danger" : "bg-subtle")} role="timer" aria-label="הזמן שנשאר">
              <Clock className="h-4 w-4" /> {fmt(remaining)}
            </span>
          )}
        </div>
        {saveError && <Alert tone="danger" title="שמירת התשובה נכשלה — בדקו את החיבור. התשובות יישמרו שוב בניסיון הבא." className="mb-3" />}
        <div className="card p-5 sm:p-7" key={q.id}>
          <div className="flex items-start justify-between">
            <QuestionHeader q={q} index={idx} total={questions.length} />
            <button type="button" onClick={() => update({ flagged: !cur?.flagged })} className={cn("flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs", cur?.flagged ? "bg-warning-soft text-warning" : "text-fg-muted hover:bg-subtle")} aria-pressed={!!cur?.flagged}>
              <Flag className="h-3.5 w-3.5" /> {cur?.flagged ? "מסומנת" : "סימון לבדיקה"}
            </button>
          </div>
          <Markdown text={q.prompt} className="mb-5 text-base" />
          <AnswerInput q={q} value={cur?.response ?? ""} onChange={(v) => update({ response: v })} disabled={submitting} />
          <div className="mt-6 flex justify-between">
            <Button variant="outline" onClick={() => go(idx - 1)} disabled={idx === 0}>
              <ChevronRight className="h-4 w-4 ltr:rotate-180" /> הקודמת
            </Button>
            {idx < questions.length - 1 ? (
              <Button onClick={() => go(idx + 1)}>
                הבאה <ChevronLeft className="h-4 w-4 ltr:rotate-180" />
              </Button>
            ) : (
              <Button onClick={() => setConfirm(true)}>הגשת המבחן</Button>
            )}
          </div>
        </div>
        <p className="mt-3 text-xs text-fg-subtle text-center">מצב מבחן: התשובות והפתרונות יוצגו רק אחרי ההגשה. התשובות נשמרות אוטומטית.</p>
      </div>
      <aside aria-label="ניווט בין השאלות" className="card p-4 h-fit lg:sticky lg:top-20">
        <div className="text-sm font-semibold mb-3">
          ניווט · {answeredCount}/{questions.length} נענו
        </div>
        <div className="grid grid-cols-6 lg:grid-cols-5 gap-1.5">
          {questions.map((x, i) => {
            const a = answers[x.id];
            return (
              <button
                key={x.id}
                type="button"
                onClick={() => go(i)}
                aria-label={`שאלה ${i + 1}${a?.response ? " (נענתה)" : ""}${a?.flagged ? " (מסומנת)" : ""}`}
                aria-current={i === idx}
                className={cn(
                  "relative h-9 rounded-lg text-sm font-medium",
                  i === idx ? "ring-2 ring-primary" : "",
                  a?.response ? "bg-primary-soft text-primary" : "bg-subtle text-fg-muted",
                )}
              >
                {i + 1}
                {a?.flagged && <span className="absolute -top-1 -end-1 h-2.5 w-2.5 rounded-full bg-warning" />}
              </button>
            );
          })}
        </div>
        <Button className="mt-4 w-full" onClick={() => setConfirm(true)}>
          הגשה
        </Button>
      </aside>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="להגיש את המבחן?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              חזרה למבחן
            </Button>
            <Button onClick={doSubmit} loading={submitting}>
              הגשה
            </Button>
          </>
        }
      >
        <div className="space-y-2 text-sm">
          <p>
            נענו {answeredCount} מתוך {questions.length} שאלות.
          </p>
          {answeredCount < questions.length && <p className="text-warning">{questions.length - answeredCount} שאלות ללא מענה.</p>}
          {flagged.length > 0 && <p className="text-warning">{flagged.length} שאלות מסומנות לבדיקה.</p>}
          <p className="text-fg-muted">אחרי ההגשה תקבלו דוח מלא עם ניתוח טעויות ותוכנית שיפור.</p>
        </div>
      </Modal>
    </div>
  );
}
