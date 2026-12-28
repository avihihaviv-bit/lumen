"use client";
import { useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, Eye, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/cn";
import { MATH_TOPICS, checkAnswer, makeProblem, topicHe, type Level, type MathProblem, type MathTopic } from "@/lib/smart/math";
import { ExplainAnother, Hints, SessionBar, Verdict, shuffle, usePractice } from "./shared";

type Mode = "deliberate" | "worked" | "interleave";
const LEVEL_HE: Record<Level, string> = { 1: "קל", 2: "בינוני", 3: "מאתגר" };
/** From a topic's name, its key, or the key of a due review ("math:fractions"). */
const topicByHe = (he?: string | null) => MATH_TOPICS.find((t) => t.he === he || t.key === he?.replace(/^math:/, ""))?.key;

export function MathTrainer({ mode, startTopic, weak, due }: { mode: Mode; startTopic?: string | null; weak: string[]; due: string[] }) {
  const method = mode === "deliberate" ? "deliberate_practice" : mode === "worked" ? "worked_examples" : "interleaving";
  const p = usePractice("math", method);
  // Weak topics first (from real results), then due reviews, then the chosen topic.
  const focus = useMemo(() => [...new Set([topicByHe(startTopic), ...due.map(topicByHe), ...weak.map(topicByHe)].filter(Boolean))] as MathTopic[], [startTopic, due, weak]);
  const [topic, setTopic] = useState<MathTopic>(focus[0] ?? "fractions");
  const [level, setLevel] = useState<Level>(1);
  const [recent, setRecent] = useState<boolean[]>([]);
  const [misses, setMisses] = useState<Record<string, number>>({});
  const nextTopic = (): MathTopic => {
    if (mode === "interleave") return shuffle(MATH_TOPICS.map((t) => t.key))[0];
    return topic;
  };
  const [prob, setProb] = useState<MathProblem>(() => makeProblem(mode === "interleave" ? shuffle(MATH_TOPICS.map((t) => t.key))[0] : (focus[0] ?? "fractions"), 1));
  const [stage, setStage] = useState<"identify" | "study" | "solve" | "done">(mode === "interleave" ? "identify" : mode === "worked" ? "study" : "solve");
  const [shownSteps, setShownSteps] = useState(1);
  const [guessTopic, setGuessTopic] = useState<MathTopic | null>(null);
  const [answer, setAnswer] = useState("");
  const [hints, setHints] = useState(0);
  const [result, setResult] = useState<ReturnType<typeof checkAnswer> | null>(null);
  const [showSol, setShowSol] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const idOptions = useMemo(() => shuffle([prob.topic, ...shuffle(MATH_TOPICS.map((t) => t.key).filter((k) => k !== prob.topic)).slice(0, 3)]), [prob]);

  const fresh = (t: MathTopic, l: Level, worked = mode === "worked") => {
    setProb(makeProblem(t, l));
    setAnswer("");
    setHints(0);
    setResult(null);
    setShowSol(false);
    setGuessTopic(null);
    setShownSteps(1);
    setStage(mode === "interleave" ? "identify" : worked ? "study" : "solve");
    setTimeout(() => input.current?.focus(), 50);
  };

  const submit = async () => {
    const r = checkAnswer(prob, answer);
    if (r.value === null) return setResult(r);
    setResult(r);
    setStage("done");
    const idOk = mode !== "interleave" || guessTopic === prob.topic;
    const score = r.ok ? Math.max(0.4, 1 - hints * 0.2) * (idOk ? 1 : 0.8) : 0;
    const rec = [...recent, r.ok].slice(-4);
    setRecent(rec);
    if (!r.ok) setMisses((m) => ({ ...m, [prob.topic]: (m[prob.topic] ?? 0) + 1 }));
    // Adaptive level: 3 right in a row → harder; 2 wrong in a row → easier.
    if (mode === "deliberate") {
      if (rec.slice(-3).length === 3 && rec.slice(-3).every(Boolean) && hints === 0 && level < 3) {
        setLevel((l) => (l + 1) as Level);
        setRecent([]);
      }
      if (rec.slice(-2).length === 2 && rec.slice(-2).every((x) => !x) && level > 1) {
        setLevel((l) => (l - 1) as Level);
        setRecent([]);
      }
    }
    await p.record({
      method,
      topic: topicHe(prob.topic),
      itemKey: `math:${prob.topic}`,
      label: `${topicHe(prob.topic)} — ${prob.prompt}`,
      correct: r.ok,
      score,
      hintsUsed: hints,
      mistake: r.ok ? null : { q: prob.prompt, given: answer, right: prob.answerText, why: r.diagnosis ?? prob.steps.map((s) => s.text).join(" ← ") },
    });
  };

  const next = () => {
    if (mode === "deliberate") {
      // More exercises where you miss: a topic you missed twice in this session comes back.
      const weakNow = Object.entries(misses).find(([t, n]) => n >= 2 && t !== topic)?.[0] as MathTopic | undefined;
      fresh(weakNow && Math.random() < 0.5 ? weakNow : topic, level);
    } else fresh(nextTopic(), mode === "worked" ? level : (shuffle([1, 2, 2, 3])[0] as Level));
  };

  return (
    <div className="space-y-4">
      <SessionBar answered={p.answered} correct={p.correct} streak={p.streak} />
      {mode !== "interleave" && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="נושא">
          {MATH_TOPICS.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-pressed={topic === t.key}
              onClick={() => {
                setTopic(t.key);
                setLevel(1);
                setRecent([]);
                fresh(t.key, 1);
              }}
              className={cn("rounded-full border px-3 py-1 text-sm transition-colors", topic === t.key ? "border-primary bg-primary text-primary-fg" : "border-border hover:bg-subtle")}
            >
              {t.he}
              {focus.includes(t.key) && <span className="ms-1 text-xs opacity-80">{due.map(topicByHe).includes(t.key) ? "⏰" : "⚠️"}</span>}
            </button>
          ))}
        </div>
      )}
      {mode !== "interleave" && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge tone="primary">רמה: {LEVEL_HE[level]}</Badge>
          {mode === "deliberate" && <span className="text-fg-muted">3 נכונות ברצף בלי רמז ← הרמה עולה · 2 טעויות ← יורדת</span>}
          <div className="ms-auto flex gap-1">
            <Button size="sm" variant="ghost" disabled={level === 1} onClick={() => (setRecent([]), setLevel((level - 1) as Level), fresh(topic, (level - 1) as Level))}>
              <TrendingDown className="h-4 w-4" /> קל יותר
            </Button>
            <Button size="sm" variant="ghost" disabled={level === 3} onClick={() => (setRecent([]), setLevel((level + 1) as Level), fresh(topic, (level + 1) as Level))}>
              <TrendingUp className="h-4 w-4" /> קשה יותר
            </Button>
          </div>
        </div>
      )}

      <div className="card animate-in space-y-4 p-5" key={prob.id}>
        <div className="flex items-center gap-2 text-xs text-fg-muted">
          {stage !== "identify" && <Badge>{topicHe(prob.topic)}</Badge>}
          <Badge>{LEVEL_HE[prob.level]}</Badge>
          {mode === "worked" && <span>{stage === "study" ? "דוגמה פתורה" : "עכשיו לבד"}</span>}
        </div>

        {mode === "worked" && stage === "study" ? (
          <>
            <p className="text-xl font-bold" dir="ltr">{prob.prompt}</p>
            <ol className="space-y-2">
              {prob.steps.slice(0, shownSteps).map((s, i) => (
                <li key={i} className="animate-in rounded-xl bg-subtle p-3">
                  <div className="font-medium" dir="auto">
                    <span className="me-2 text-primary">שלב {i + 1}:</span>
                    {s.text}
                  </div>
                  {s.why && <div className="mt-1 text-sm text-fg-muted">💭 למה? {s.why}</div>}
                </li>
              ))}
            </ol>
            {shownSteps < prob.steps.length ? (
              <Button variant="soft" onClick={() => setShownSteps((n) => n + 1)}>
                <ChevronDown className="h-4 w-4" /> השלב הבא
              </Button>
            ) : (
              <div className="space-y-3">
                <p className="font-semibold text-success">התשובה: <span dir="ltr">{prob.answerText}</span></p>
                <ExplainAnother subject="math" question={prob.prompt} />
                <Button
                  onClick={() => {
                    setProb(makeProblem(prob.topic, prob.level));
                    setStage("solve");
                    setAnswer("");
                    setHints(0);
                    setResult(null);
                    setTimeout(() => input.current?.focus(), 50);
                  }}
                >
                  עכשיו תרגיל דומה — לבד <ArrowLeft className="h-4 w-4 ltr:rotate-180" />
                </Button>
              </div>
            )}
          </>
        ) : (
          <>
            <p className="text-xl font-bold leading-relaxed" dir="auto">{prob.prompt}</p>
            {stage === "identify" && (
              <div>
                <p className="mb-2 text-sm font-medium">שלב 1: איזה סוג תרגיל זה? (מה השיטה?)</p>
                <div className="grid grid-cols-2 gap-2">
                  {idOptions.map((t) => (
                    <Button key={t} variant="outline" onClick={() => (setGuessTopic(t), setStage("solve"), setTimeout(() => input.current?.focus(), 50))}>
                      {topicHe(t)}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {mode === "interleave" && guessTopic && (
              <Verdict ok={guessTopic === prob.topic} title={guessTopic === prob.topic ? `זיהוי נכון: ${topicHe(prob.topic)}` : `זה בעצם ${topicHe(prob.topic)}`}>
                השיטה: {MATH_TOPICS.find((t) => t.key === prob.topic)?.how}
              </Verdict>
            )}
            {(stage === "solve" || stage === "done") && (
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (stage === "solve") void submit();
                }}
              >
                <label className="flex-1 min-w-40">
                  <span className="mb-1 block text-sm font-medium">{mode === "interleave" ? "שלב 2: " : ""}התשובה שלך</span>
                  <Input ref={input} value={answer} onChange={(e) => setAnswer(e.target.value)} dir="ltr" inputMode="text" placeholder="למשל 5/6 או 12" disabled={stage === "done"} aria-label="התשובה שלך" />
                </label>
                {stage === "solve" && <Button type="submit" disabled={!answer.trim()}>בדיקה</Button>}
              </form>
            )}
            {stage === "solve" && <Hints subject="math" question={prob.prompt} attempt={answer} hints={prob.hints} used={hints} onUse={() => setHints((h) => h + 1)} />}
            {result && result.value === null && <p className="text-sm text-danger">{result.diagnosis}</p>}
            {stage === "done" && result && (
              <div className="space-y-3">
                <Verdict ok={result.ok} title={result.ok ? (hints ? "נכון — עם רמז" : "נכון!") : `התשובה הנכונה: ${prob.answerText}`}>
                  {!result.ok && result.diagnosis && <p className="font-medium">🔍 {result.diagnosis}</p>}
                  {result.ok && !showSol && <p>רוצים לראות את הפתרון המלא? (כדאי — לבדוק שגם הדרך נכונה)</p>}
                </Verdict>
                {(!result.ok || showSol) && (
                  <ol className="space-y-2">
                    {prob.steps.map((s, i) => (
                      <li key={i} className="rounded-xl bg-subtle p-3 text-sm">
                        <div className="font-medium" dir="auto">{s.text}</div>
                        {s.why && <div className="mt-0.5 text-fg-muted">💭 {s.why}</div>}
                      </li>
                    ))}
                  </ol>
                )}
                {!result.ok && <ExplainAnother subject="math" question={prob.prompt} />}
                <div className="flex flex-wrap gap-2">
                  <Button onClick={next}>
                    <RefreshCw className="h-4 w-4" /> תרגיל הבא
                  </Button>
                  {result.ok && !showSol && (
                    <Button variant="ghost" onClick={() => setShowSol(true)}>
                      <Eye className="h-4 w-4" /> הפתרון המלא
                    </Button>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
      {Object.keys(misses).length > 0 && (
        <p className="text-sm text-fg-muted">
          בסבב הזה טעית ב: {Object.entries(misses).map(([t, n]) => `${topicHe(t)} (${n})`).join(", ")} — {mode === "deliberate" ? "תרגילים מהנושאים האלה יחזרו בסבב." : "הם נכנסו לחזרות שלך."}
        </p>
      )}
    </div>
  );
}
