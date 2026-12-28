"use client";
import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/cn";
import { parseAnswer } from "@/lib/smart/math";
import { FORMULAS, PHYS_FAMILIES, makePhysProblem, makeScene, type FormulaKey, type PhysProblem, type Scene } from "@/lib/smart/physics";
import { ExplainAnother, Hints, SessionBar, Verdict, usePractice } from "./shared";

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * 0.005);

function Choice({ options, picked, right, onPick, render, label }: { options: string[]; picked: string | null; right: string; onPick: (o: string) => void; render?: (o: string) => React.ReactNode; label: string }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          disabled={picked !== null}
          onClick={() => onPick(o)}
          className={cn(
            "rounded-xl border px-3 py-2.5 text-start text-sm transition-colors",
            picked === null ? "border-border hover:border-primary hover:bg-primary-soft" : o === right ? "border-success bg-success-soft font-semibold" : o === picked ? "border-danger bg-danger-soft" : "border-border opacity-60",
          )}
        >
          {render ? render(o) : o}
        </button>
      ))}
    </div>
  );
}

/** Problem-based learning: what is asked → which formula → substitute and answer with units. */
export function PhysicsProblems({ due }: { due: string[] }) {
  const p = usePractice("physics", "problem_based");
  const queue = useMemo(() => due.map((k) => k.replace("phys:", "")).filter((f): f is FormulaKey => (PHYS_FAMILIES as string[]).includes(f)), [due]);
  const [prob, setProb] = useState<PhysProblem>(() => makePhysProblem(queue[0]));
  const [asked, setAsked] = useState<string | null>(null);
  const [formula, setFormula] = useState<string | null>(null);
  const [ans, setAns] = useState("");
  const [done, setDone] = useState<null | { ok: boolean; why: string | null }>(null);
  const [hints, setHints] = useState(0);
  const [n, setN] = useState(1);
  const [badNumber, setBadNumber] = useState(false);

  const submit = async () => {
    const v = parseAnswer(ans);
    setBadNumber(v === null);
    if (v === null) return;
    const ok = near(v, prob.answer);
    const why = ok ? null : (prob.wrong.find((w) => near(v, w.value))?.why ?? null);
    setDone({ ok, why });
    const steps = [asked === prob.asked, formula === prob.formula, ok];
    const score = (steps.filter(Boolean).length / 3) * (ok ? Math.max(0.5, 1 - hints * 0.2) : 1);
    await p.record({
      method: "problem_based",
      topic: prob.topic,
      itemKey: `phys:${prob.family}`,
      label: FORMULAS[prob.family].he,
      correct: steps.every(Boolean),
      score: Math.round(score * 100) / 100,
      hintsUsed: hints,
      mistake: steps.every(Boolean) ? null : { q: prob.text, given: `${ans} ${prob.unit}${asked !== prob.asked ? ` · מבוקש: ${asked}` : ""}${formula !== prob.formula ? ` · נוסחה: ${FORMULAS[formula as FormulaKey]?.text}` : ""}`, right: `${prob.answer} ${prob.unit} (${FORMULAS[prob.formula].text})`, why: why ?? prob.substitution },
    });
  };
  const next = () => {
    setProb(makePhysProblem(n < queue.length ? queue[n] : undefined));
    setN((x) => x + 1);
    setAsked(null);
    setFormula(null);
    setAns("");
    setDone(null);
    setHints(0);
  };
  return (
    <div className="space-y-4">
      <SessionBar answered={p.answered} correct={p.correct} streak={p.streak} />
      <div className="card animate-in space-y-4 p-5" key={prob.id}>
        <div className="flex gap-2">
          <Badge>{prob.topic}</Badge>
          {queue.includes(prob.family) && <Badge tone="warning">⏰ חזרה</Badge>}
        </div>
        <p className="text-lg font-semibold leading-relaxed">{prob.text}</p>
        <div className="rounded-xl bg-subtle p-3 text-sm">
          <b>נתונים:</b>{" "}
          {prob.givens.map((g) => (
            <span key={g.sym} dir="ltr" className="me-3 inline-block">
              {g.sym} = {g.value}
            </span>
          ))}
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">שלב 1 · מה מבקשים למצוא?</p>
          <Choice label="המבוקש" options={prob.askedOptions} picked={asked} right={prob.asked} onPick={setAsked} />
        </div>
        {asked && (
          <div className="animate-in space-y-2">
            <p className="text-sm font-medium">שלב 2 · איזו נוסחה מקשרת בין הנתונים למבוקש?</p>
            <Choice label="הנוסחה" options={prob.formulaOptions} picked={formula} right={prob.formula} onPick={setFormula} render={(o) => <span dir="ltr">{FORMULAS[o as FormulaKey].text} <span className="text-fg-muted">· {FORMULAS[o as FormulaKey].he}</span></span>} />
          </div>
        )}
        {formula && (
          <form className="animate-in space-y-2" onSubmit={(e) => (e.preventDefault(), !done && void submit())}>
            <p className="text-sm font-medium">שלב 3 · הציבו וחשבו (התשובה ב-{prob.unit})</p>
            <div className="flex gap-2">
              <Input value={ans} onChange={(e) => setAns(e.target.value)} dir="ltr" placeholder={`מספר, ב-${prob.unit}`} disabled={!!done} aria-label="התשובה" className="max-w-48" />
              {!done && <Button type="submit" disabled={!ans.trim()}>בדיקה</Button>}
            </div>
            {badNumber && !done && <p role="alert" className="text-sm text-danger">כתבו מספר, למשל 12 או 2.5. את היחידות לא צריך לכתוב.</p>}
            {!done && <Hints subject="physics" question={prob.text} attempt={ans} hints={prob.hints} used={hints} onUse={() => setHints((h) => h + 1)} />}
          </form>
        )}
        {done && (
          <div className="space-y-3">
            <Verdict ok={done.ok && asked === prob.asked && formula === prob.formula} title={done.ok ? (asked === prob.asked && formula === prob.formula ? "מצוין — כל השלבים נכונים!" : "התשובה נכונה, אבל לא כל השלבים") : `התשובה: ${prob.answer} ${prob.unit}`}>
              {done.why && <p className="font-medium">🔍 {done.why}</p>}
              <p className="mt-1" dir="ltr">{prob.substitution}</p>
              <p className="mt-1 text-fg-muted">✔ {prob.check}</p>
            </Verdict>
            {!done.ok && <ExplainAnother subject="physics" question={prob.text} />}
            <Button onClick={next}>
              <RefreshCw className="h-4 w-4" /> בעיה הבאה
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function ForceSvg({ s }: { s: Extract<Scene, { kind: "forces" }> }) {
  const scale = 9;
  const arrow = (x1: number, len: number, dirX: 1 | -1, y: number, label: string, color: string) => {
    const x2 = x1 + dirX * len;
    return (
      <g key={`${label}${y}${x1}`}>
        <line x1={x1} y1={y} x2={x2} y2={y} stroke={color} strokeWidth={5} />
        <polygon points={`${x2},${y} ${x2 - dirX * 12},${y - 8} ${x2 - dirX * 12},${y + 8}`} fill={color} />
        <text x={(x1 + x2) / 2} y={y - 12} textAnchor="middle" fontSize={15} fontWeight={700} fill={color}>
          {label}
        </text>
      </g>
    );
  };
  return (
    <svg viewBox="0 0 400 220" className="w-full max-w-md" role="img" aria-label={`ארגז: ${s.right.map((f) => `${f} ניוטון ימינה`).join(", ")}${s.left.length ? ", " + s.left.map((f) => `${f} ניוטון שמאלה`).join(", ") : ""}`} style={{ direction: "ltr" }}>
      <line x1={20} y1={170} x2={380} y2={170} stroke="var(--border-strong)" strokeWidth={2} />
      <rect x={160} y={90} width={80} height={80} rx={6} fill="var(--primary-soft)" stroke="var(--primary)" strokeWidth={2} />
      {s.right.map((f, i) => arrow(240, f * scale, 1, 115 + i * 30, `${f} N`, "var(--chart-1)"))}
      {s.left.map((f, i) => arrow(160, f * scale, -1, 115 + i * 30, `${f} N`, "var(--chart-3)"))}
      <g>
        <line x1={200} y1={90} x2={200} y2={50} stroke="var(--fg-subtle)" strokeWidth={3} />
        <polygon points="200,42 194,54 206,54" fill="var(--fg-subtle)" />
        <text x={212} y={60} fontSize={12} fill="var(--fg-muted)">N = {s.up}</text>
        <line x1={200} y1={170} x2={200} y2={205} stroke="var(--fg-subtle)" strokeWidth={3} />
        <polygon points="200,213 194,201 206,201" fill="var(--fg-subtle)" />
        <text x={212} y={208} fontSize={12} fill="var(--fg-muted)">W = {s.down}</text>
      </g>
    </svg>
  );
}

function EnergyBars({ s, reveal }: { s: Extract<Scene, { kind: "energy" }>; reveal: boolean }) {
  const H = 150;
  const bar = (x: number, v: number, label: string, color: string, hidden = false) => (
    <g>
      <rect x={x} y={20 + H - (v / s.total) * H} width={50} height={(v / s.total) * H} fill={hidden ? "transparent" : color} stroke={hidden ? "var(--border-strong)" : "none"} strokeDasharray={hidden ? "5 4" : undefined} rx={4} />
      {hidden && <rect x={x} y={20} width={50} height={H} fill="none" stroke="var(--border-strong)" strokeDasharray="5 4" rx={4} />}
      <text x={x + 25} y={H + 40} textAnchor="middle" fontSize={13} fill="var(--fg)">{label}</text>
      {!hidden && <text x={x + 25} y={14 + H - (v / s.total) * H} textAnchor="middle" fontSize={12} fill="var(--fg-muted)">{v} J</text>}
      {hidden && <text x={x + 25} y={H / 2 + 24} textAnchor="middle" fontSize={22} fill="var(--fg-muted)">?</text>}
    </g>
  );
  return (
    <svg viewBox="0 0 400 200" className="w-full max-w-md" role="img" aria-label={`כדור במסה ${s.m} ק"ג שנפל מגובה ${s.H} מטר, נמצא עכשיו בגובה ${s.h} מטר`} style={{ direction: "ltr" }}>
      <line x1={40} y1={170} x2={40} y2={20} stroke="var(--border-strong)" />
      <text x={30} y={24} textAnchor="end" fontSize={11} fill="var(--fg-muted)">{s.H} m</text>
      <circle cx={40} cy={170 - (s.h / s.H) * 150} r={9} fill="var(--chart-2)" />
      <text x={30} y={174 - (s.h / s.H) * 150} textAnchor="end" fontSize={11} fill="var(--fg-muted)">{s.h} m</text>
      {bar(110, s.total, "התחלה (Ep)", "var(--chart-4)")}
      {bar(190, s.ep, "Ep עכשיו", "var(--chart-1)")}
      {bar(270, s.ek, "Ek עכשיו", "var(--chart-2)", !reveal)}
    </svg>
  );
}

const dirHe = { right: "ימינה", left: "שמאלה", none: "אין (מאוזן)" } as const;

/** Visual learning: read force arrows and energy bars, then conclude. */
export function PhysicsVisual() {
  const p = usePractice("physics", "visual");
  const [s, setS] = useState<Scene>(() => makeScene());
  const [dir, setDir] = useState<string | null>(null);
  const [val, setVal] = useState("");
  const [done, setDone] = useState<boolean | null>(null);
  const [badNumber, setBadNumber] = useState(false);
  const [hints, setHints] = useState(0);
  const rightVal = s.kind === "forces" ? s.net : s.ek;
  const submit = async () => {
    const v = parseAnswer(val);
    setBadNumber(v === null);
    if (v === null || (s.kind === "forces" && !dir)) return;
    const ok = near(v, rightVal) && (s.kind === "energy" || dir === s.dir || (s.net === 0 && dir === "none"));
    setDone(ok);
    await p.record({
      method: "visual",
      topic: s.kind === "forces" ? "כוחות" : "אנרגיה",
      itemKey: `phys:visual:${s.kind}`,
      label: s.kind === "forces" ? "כוח שקול מתרשים" : "עמודות אנרגיה",
      correct: ok,
      score: ok ? Math.max(0.5, 1 - hints * 0.2) : 0,
      hintsUsed: hints,
      mistake: ok ? null : { q: s.kind === "forces" ? `ימינה: ${s.right.join("+")} N, שמאלה: ${s.left.join("+") || 0} N — כוח שקול?` : `נפל מ-${s.H} m, עכשיו ב-${s.h} m — Ek?`, given: `${val} ${s.kind === "forces" ? `N ${dirHe[dir as keyof typeof dirHe]}` : "J"}`, right: s.kind === "forces" ? `${s.net} N ${dirHe[s.dir]}` : `${s.ek} J` },
    });
  };
  const next = () => (setS(makeScene()), setDir(null), setVal(""), setDone(null), setHints(0));
  return (
    <div className="space-y-4">
      <SessionBar answered={p.answered} correct={p.correct} streak={p.streak} />
      <div className="card animate-in space-y-4 p-5" key={s.id}>
        {s.kind === "forces" ? (
          <>
            <p className="font-semibold">מה הכוח השקול על הארגז, ולאיזה כיוון?</p>
            <div className="grid place-items-center rounded-2xl bg-subtle p-3"><ForceSvg s={s} /></div>
            <p className="text-xs text-fg-muted">אורך החץ מראה את גודל הכוח. הכוחות האנכיים (משקל ונורמל) מאזנים זה את זה.</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="כיוון">
              {(["right", "left", "none"] as const).map((d) => (
                <Button key={d} variant={dir === d ? "primary" : "outline"} size="sm" disabled={done !== null} onClick={() => setDir(d)} aria-pressed={dir === d}>
                  {dirHe[d]}
                </Button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="font-semibold">כדור במסה {s.m} kg נפל ממנוחה מגובה {s.H} m (בלי חיכוך). עכשיו הוא בגובה {s.h} m. כמה אנרגיה קינטית יש לו?</p>
            <div className="grid place-items-center rounded-2xl bg-subtle p-3"><EnergyBars s={s} reveal={done !== null} /></div>
          </>
        )}
        <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), done === null && void submit())}>
          <Input value={val} onChange={(e) => setVal(e.target.value)} dir="ltr" placeholder={s.kind === "forces" ? "גודל (N)" : "Ek (J)"} aria-label="התשובה" className="max-w-40" disabled={done !== null} />
          {done === null && <Button type="submit" disabled={!val.trim() || (s.kind === "forces" && !dir)}>בדיקה</Button>}
        </form>
        {badNumber && done === null && <p role="alert" className="text-sm text-danger">כתבו מספר, למשל 12 או 2.5. את היחידות לא צריך לכתוב.</p>}
        {done === null && (
          <Hints
            subject="physics"
            question={s.kind === "forces" ? "חישוב כוח שקול מתרשים כוחות" : "שימור אנרגיה בנפילה"}
            hints={s.kind === "forces" ? ["כוחות לאותו כיוון — מחברים. לכיוונים הפוכים — מחסירים.", `ימינה: ${s.right.reduce((a, b) => a + b, 0)} N בסך הכל. ושמאלה?`] : ["בלי חיכוך האנרגיה הכוללת נשמרת: Ep + Ek = האנרגיה בהתחלה.", `בהתחלה: ${s.total} J. עכשיו Ep = ${s.ep} J. מה נשאר ל-Ek?`]}
            used={hints}
            onUse={() => setHints((h) => h + 1)}
          />
        )}
        {done !== null && (
          <>
            <Verdict ok={done} title={done ? "נכון!" : `התשובה: ${rightVal} ${s.kind === "forces" ? `N ${dirHe[s.kind === "forces" ? s.dir : "none"]}` : "J"}`}>
              {s.kind === "forces" ? (
                <p dir="auto">
                  ימינה {s.right.reduce((a, b) => a + b, 0)} N, שמאלה {s.left.reduce((a, b) => a + b, 0)} N ← הפרש {s.net} N {s.net ? `${dirHe[s.dir]} ← הארגז מאיץ ${dirHe[s.dir]}` : "← הכוחות מאוזנים: הארגז במנוחה או במהירות קבועה"}.
                </p>
              ) : (
                <p>
                  בהתחלה Ep = {s.m}·10·{s.H} = {s.total} J. עכשיו Ep = {s.m}·10·{s.h} = {s.ep} J. האנרגיה נשמרת ← Ek = {s.total} − {s.ep} = {s.ek} J.
                </p>
              )}
            </Verdict>
            <Button onClick={next}>
              <RefreshCw className="h-4 w-4" /> תרשים הבא
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
