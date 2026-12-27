"use client";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Check, Lightbulb, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { Progress } from "@/components/ui/misc";
import { cn } from "@/lib/cn";
import { coachHint, finishPractice, recordPractice } from "@/server/actions/smart";
import type { SmartSubject } from "@/lib/smart/methods";

export type PracticeResult = Parameters<typeof recordPractice>[0]["results"][number];

/** Inline marks used in the method cards: **bold**, ==highlight==, [[left-to-right]]. */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|==[^=]+==|\[\[[^\]]+\]\])/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("**") ? (
          <b key={i}>{p.slice(2, -2)}</b>
        ) : p.startsWith("==") ? (
          <mark key={i} className="rounded bg-warning-soft px-1 text-fg">{p.slice(2, -2)}</mark>
        ) : p.startsWith("[[") ? (
          <span key={i} dir="ltr" className="font-medium text-primary [unicode-bidi:isolate]">{p.slice(2, -2)}</span>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

/**
 * A practice session: every answer is saved right away (so nothing is lost when leaving),
 * and the session's XP / study time is recorded once, when it ends or the page is left.
 */
export function usePractice(subject: SmartSubject, method: string) {
  const toast = useToast();
  const [answered, setAnswered] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [streak, setStreak] = useState(0);
  const session = useRef(Math.random().toString(36).slice(2, 12));
  const started = useRef(Date.now());
  const count = useRef(0);
  const finished = useRef(false);

  const record = useCallback(
    async (r: PracticeResult | PracticeResult[]) => {
      const results = Array.isArray(r) ? r : [r];
      if (!results.length) return null;
      count.current += results.length;
      setAnswered((n) => n + results.length);
      const ok = results.filter((x) => x.correct).length;
      setCorrect((n) => n + ok);
      setStreak((s) => (results.every((x) => x.correct) ? s + results.length : 0));
      const res = await recordPractice({ subject, results });
      if (!res.ok) toast({ tone: "error", title: "התשובה לא נשמרה", body: res.error });
      return res.ok ? res.data : null;
    },
    [subject, toast],
  );

  const finish = useCallback(
    async (quiet = false) => {
      if (finished.current || count.current < 1) return;
      finished.current = true;
      const r = await finishPractice({ subject, method, sessionId: session.current, durationSec: Math.round((Date.now() - started.current) / 1000), answered: count.current });
      if (!quiet && r.ok && r.data.xp) toast({ tone: "xp", title: `+${r.data.xp} XP` });
    },
    [subject, method, toast],
  );

  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && void finish(true);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      void finish(true);
    };
  }, [finish]);

  return { record, finish, answered, correct, streak };
}

export function SessionBar({ answered, correct, streak, goal = 10 }: { answered: number; correct: number; streak: number; goal?: number }) {
  return (
    <div className="card flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm" aria-live="polite">
      <span>
        תשובות: <b className="tabular-nums">{answered}</b>
      </span>
      <span>
        נכונות: <b className="tabular-nums">{answered ? Math.round((correct / answered) * 100) : 0}%</b>
      </span>
      {streak >= 2 && <span className="font-semibold text-accent">🔥 {streak} ברצף</span>}
      <div className="min-w-32 flex-1">
        <Progress value={Math.min(answered, goal)} max={goal} tone="success" label={`יעד הסבב: ${Math.min(answered, goal)} מתוך ${goal}`} />
      </div>
      <span className="text-xs text-fg-muted">נשמר אוטומטית</span>
    </div>
  );
}

/** Feedback box after an answer. */
export function Verdict({ ok, title, children }: { ok: boolean; title?: string; children?: React.ReactNode }) {
  return (
    <div role="status" className={cn("animate-in fade-in slide-in-from-bottom-1 rounded-2xl border p-4 text-sm leading-relaxed", ok ? "border-success/40 bg-success-soft" : "border-danger/40 bg-danger-soft")}>
      <div className="mb-1 flex items-center gap-2 font-semibold">
        {ok ? <Check className="h-4 w-4 text-success" /> : <X className="h-4 w-4 text-danger" />}
        {title ?? (ok ? "נכון!" : "לא בדיוק")}
      </div>
      {children}
    </div>
  );
}

/**
 * Gradual hints: first the built-in ones, then the AI coach's (which never gives the answer).
 * The number of hints used lowers the item's score and brings its review sooner.
 */
export function Hints({ subject, question, attempt, hints, used, onUse }: { subject: SmartSubject; question: string; attempt?: string; hints: string[]; used: number; onUse: () => void }) {
  const [ai, setAi] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [noAi, setNoAi] = useState(false);
  const shown = hints.slice(0, used);
  const more = async () => {
    if (used < hints.length) return onUse();
    setBusy(true);
    const r = await coachHint({ subject, question, attempt: attempt ?? "", level: Math.min(3, ai.length + 1) as 1 | 2 | 3, mode: "hint" });
    setBusy(false);
    if (r.ok && r.data.text) {
      setAi((a) => [...a, r.data.text!]);
      onUse();
    } else setNoAi(true);
  };
  const canMore = used < hints.length || (!noAi && ai.length < 3);
  return (
    <div className="space-y-2">
      {[...shown, ...ai].map((h, i) => (
        <p key={i} className="animate-in fade-in flex gap-2 rounded-xl bg-warning-soft px-3 py-2 text-sm">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <span>
            <b>רמז {i + 1}{i >= shown.length ? " (מאמן AI)" : ""}: </b>
            {h}
          </span>
        </p>
      ))}
      {canMore && (
        <Button type="button" variant="ghost" size="sm" onClick={more} disabled={busy}>
          {used >= hints.length ? <Sparkles className="h-4 w-4" /> : <Lightbulb className="h-4 w-4" />}
          {busy ? "המאמן חושב…" : used === 0 ? "רמז" : used >= hints.length ? "רמז נוסף מהמאמן" : "רמז נוסף"}
        </Button>
      )}
      {noAi && used >= hints.length && <p className="text-xs text-fg-muted">אין רמזים נוספים. נסו בכל זאת — טעות היא חלק מהלמידה.</p>}
    </div>
  );
}

/** "Explain it another way" — the AI coach explains the idea (not the answer) in a chosen style. */
export function ExplainAnother({ subject, question }: { subject: SmartSubject; question: string }) {
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async (style: "simple" | "example" | "analogy" | "steps") => {
    setBusy(true);
    setErr(null);
    const r = await coachHint({ subject, question, mode: "explain", style });
    setBusy(false);
    if (r.ok && r.data.text) setText(r.data.text);
    else setErr(r.ok ? "מאמן ה-AI לא מחובר כרגע. אפשר להוסיף מפתח בעמוד מפתחות AI." : r.error);
  };
  return (
    <div className="rounded-2xl border border-border p-3">
      <p className="mb-2 text-sm font-medium">🔄 להסביר לי אחרת:</p>
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ["simple", "במילים פשוטות"],
            ["example", "עם דוגמה"],
            ["analogy", "עם משל"],
            ["steps", "שלב אחר שלב"],
          ] as const
        ).map(([k, l]) => (
          <Button key={k} type="button" size="sm" variant="outline" disabled={busy} onClick={() => go(k)}>
            {l}
          </Button>
        ))}
      </div>
      {busy && <p className="mt-2 text-sm text-fg-muted">המאמן כותב…</p>}
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
      {text && <p className="animate-in fade-in mt-2 whitespace-pre-wrap rounded-xl bg-subtle p-3 text-sm leading-relaxed">{text}</p>}
    </div>
  );
}

export const shuffle = <T,>(xs: readonly T[]) => [...xs].sort(() => Math.random() - 0.5);

/** Lenient text compare for typed answers (Hebrew/English): case, niqqud, punctuation and spaces don't matter. */
export function sameText(a: string, b: string) {
  const n = (s: string) =>
    s
      .toLowerCase()
      .replace(/[\u0591-\u05C7]/g, "")
      .replace(/[^\p{L}\p{N}' ]/gu, "")
      .replace(/\s+/g, " ")
      .trim();
  return n(a) === n(b);
}
export const matchesAny = (given: string, accepted: string[]) => accepted.some((x) => sameText(given, x));
