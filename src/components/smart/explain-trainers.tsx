"use client";
import { useMemo, useRef, useState } from "react";
import { Check, Eye, EyeOff, RotateCcw, Save, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form";
import { Badge, Progress } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { CONCEPT_MAPS, FEYNMAN_TOPICS, RECALL_SCIENCE, type MapTemplate, type RecallMaterial } from "@/lib/smart/content";
import { analyzeFeynman, deleteConceptMap, saveConceptMap } from "@/server/actions/smart";
import type { SmartSubject } from "@/lib/smart/methods";
import { ExplainAnother, SessionBar, Verdict, usePractice } from "./shared";

type FeynmanResult = Extract<Awaited<ReturnType<typeof analyzeFeynman>>, { ok: true }>["data"];

/** Feynman trainer: explain → analysis (covered / missing / wrong) → improved explanation → try again. */
export function FeynmanTrainer({ subject, due }: { subject: "physics" | "science" | "hebrew"; due: string[] }) {
  const p = usePractice(subject, "feynman");
  const topics = FEYNMAN_TOPICS.filter((t) => t.subject === subject);
  const dueIds = due.filter((k) => k.startsWith(`${subject}:feynman:`)).map((k) => k.split(":").pop());
  const [topicId, setTopicId] = useState(topics.find((t) => dueIds.includes(t.id))?.id ?? topics[0].id);
  const t = topics.find((x) => x.id === topicId)!;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<FeynmanResult | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [showModel, setShowModel] = useState(false);

  const check = async () => {
    setBusy(true);
    setErr(null);
    const r = await analyzeFeynman({ topicId, explanation: text, attempt: Math.min(20, history.length + 1) });
    setBusy(false);
    if (!r.ok) return setErr(r.fieldErrors?.explanation ?? r.error);
    setRes(r.data);
    const score = (r.data.ai?.score ?? r.data.rule.score) / 100;
    setHistory((h) => [...h, Math.round(score * 100)]);
    await p.record({
      method: "feynman",
      topic: t.title,
      itemKey: `${subject}:feynman:${t.id}`,
      label: t.title,
      correct: score >= 0.7,
      score,
      hintsUsed: 0,
      mistake: score >= 0.7 ? null : { q: t.prompt, given: text.slice(0, 280), right: (r.data.ai?.missing ?? r.data.rule.missing).slice(0, 3).join(" · ") || "הסבר מלא יותר", why: (r.data.ai?.wrong.map((w) => w.fix) ?? r.data.rule.wrong).slice(0, 2).join(" ") },
    });
  };
  const again = () => (setRes(null), setShowModel(false));
  const covered = res ? (res.ai?.covered ?? res.rule.covered) : [];
  const missing = res ? (res.ai?.missing ?? res.rule.missing) : [];
  const wrong = res ? (res.ai ? res.ai.wrong.map((w) => `${w.said} ← ${w.fix}`) : res.rule.wrong) : [];
  const score = res ? (res.ai?.score ?? res.rule.score) : 0;

  return (
    <div className="space-y-4">
      <SessionBar answered={p.answered} correct={p.correct} streak={p.streak} goal={3} />
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="נושא">
        {topics.map((x) => (
          <button key={x.id} type="button" aria-pressed={x.id === topicId} disabled={busy} onClick={() => (setTopicId(x.id), setText(""), setErr(null), setRes(null), setHistory([]), setShowModel(false))} className={cn("rounded-full border px-3 py-1 text-sm", x.id === topicId ? "border-primary bg-primary text-primary-fg" : "border-border hover:bg-subtle")}>
            {x.title}
            {dueIds.includes(x.id) && " ⏰"}
          </button>
        ))}
      </div>
      <div className="card animate-in space-y-4 p-5" key={t.id}>
        <div>
          <h2 className="text-lg font-bold">🗣️ {t.title}</h2>
          <p className="mt-1">{t.prompt}</p>
          <p className="mt-1 text-sm text-fg-muted">כתבו כאילו אתם מסבירים לילד בן 10: מילים פשוטות, דוגמה מהחיים, ולמה זה ככה.</p>
        </div>
        {!res ? (
          <>
            <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} maxLength={6000} disabled={busy} placeholder="ההסבר שלי…" aria-label="ההסבר שלי" />
            <div className="flex items-center gap-3">
              <Button onClick={check} disabled={busy || text.trim().length < 15}>
                <Sparkles className="h-4 w-4" /> {busy ? "בודק את ההסבר…" : "בדיקת ההסבר"}
              </Button>
              <span className="text-xs text-fg-muted">{text.trim().split(/\s+/).filter(Boolean).length} מילים</span>
            </div>
            {err && <p className="text-sm text-danger">{err}</p>}
          </>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-40">
                <Progress value={score} tone={score >= 70 ? "success" : score >= 40 ? "warning" : "danger"} label={`ציון ההסבר: ${score}`} />
              </div>
              <b className="tabular-nums">{score}/100</b>
              {history.length > 1 && <span className="text-sm text-fg-muted">ניסיונות: {history.join(" ← ")}</span>}
              {!res.ai && <Badge>בדיקה לפי מילות מפתח (בלי AI)</Badge>}
            </div>
            {covered.length > 0 && (
              <div className="rounded-xl bg-success-soft p-3 text-sm">
                <b>✅ הסברת טוב:</b>
                <ul className="mt-1 list-disc ps-5">{covered.map((c) => <li key={c}>{c}</li>)}</ul>
              </div>
            )}
            {missing.length > 0 && (
              <div className="rounded-xl bg-warning-soft p-3 text-sm">
                <b>🧩 חסר בהסבר:</b>
                <ul className="mt-1 list-disc ps-5">{missing.map((c) => <li key={c}>{c}</li>)}</ul>
              </div>
            )}
            {wrong.length > 0 && (
              <div className="rounded-xl bg-danger-soft p-3 text-sm">
                <b>⚠️ שגוי או מבלבל:</b>
                <ul className="mt-1 list-disc ps-5">{wrong.map((c) => <li key={c}>{c}</li>)}</ul>
              </div>
            )}
            {res.ai?.nextTry && <p className="text-sm"><b>🎯 בניסיון הבא:</b> {res.ai.nextTry}</p>}
            {showModel ? (
              <div className="rounded-xl border border-primary/30 bg-primary-soft p-3 text-sm leading-relaxed">
                <b>💡 הסבר משופר:</b>
                <p className="mt-1">{res.ai?.improved || res.model}</p>
              </div>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setShowModel(true)}>
                <Eye className="h-4 w-4" /> הצג הסבר משופר
              </Button>
            )}
            <div className="flex flex-wrap gap-2">
              <Button onClick={again}>
                <RotateCcw className="h-4 w-4" /> לנסות להסביר שוב
              </Button>
            </div>
            <ExplainAnother subject={subject} question={`${t.title}: ${t.prompt}`} />
          </div>
        )}
      </div>
    </div>
  );
}

/** Active recall: read → hide → answer from memory → see what was forgotten. */
export function RecallTrainer({ subject, materials = RECALL_SCIENCE, due }: { subject: SmartSubject; materials?: RecallMaterial[]; due: string[] }) {
  const p = usePractice(subject, "active_recall");
  const first = materials.find((m) => due.some((k) => k.includes(`:recall:${m.id}`))) ?? materials[0];
  const [mat, setMat] = useState<RecallMaterial>(first);
  const [stage, setStage] = useState<"read" | "answer" | "done">("read");
  const [answers, setAnswers] = useState<string[]>([]);
  const [marks, setMarks] = useState<boolean[]>([]);
  const auto = (a: string, accept: string[], need = 1) => accept.filter((k) => a.replace(/[\u0591-\u05C7]/g, "").includes(k)).length >= need;
  const check = async () => {
    const m = mat.questions.map((q, i) => auto(answers[i] ?? "", q.accept, q.need));
    setMarks(m);
    setStage("done");
    await p.record(
      mat.questions.map((q, i) => ({
        method: "active_recall",
        topic: mat.title,
        itemKey: `${subject}:recall:${mat.id}:${i}`,
        label: q.q,
        correct: m[i],
        score: m[i] ? 1 : 0,
        hintsUsed: 0,
        mistake: m[i] ? null : { q: q.q, given: answers[i] || "(לא נזכרתי)", right: q.answer },
      })),
    );
  };
  // The student can correct an automatic check that missed a right answer in other words.
  const override = async (i: number) => {
    const q = mat.questions[i];
    setMarks((m) => m.map((x, j) => (j === i ? true : x)));
    await p.record({ method: "active_recall", topic: mat.title, itemKey: `${subject}:recall:${mat.id}:${i}`, label: q.q, correct: true, score: 0.8, hintsUsed: 0, rating: 2 });
  };
  const forgotten = mat.questions.filter((_, i) => stage === "done" && !marks[i]);
  return (
    <div className="space-y-4">
      <SessionBar answered={p.answered} correct={p.correct} streak={p.streak} goal={mat.questions.length} />
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="חומר">
        {materials.map((m) => (
          <button key={m.id} type="button" aria-pressed={m.id === mat.id} onClick={() => (setMat(m), setStage("read"), setAnswers([]), setMarks([]))} className={cn("rounded-full border px-3 py-1 text-sm", m.id === mat.id ? "border-primary bg-primary text-primary-fg" : "border-border hover:bg-subtle")}>
            {m.title}
            {due.some((k) => k.includes(`:recall:${m.id}`)) && " ⏰"}
          </button>
        ))}
      </div>
      <div className="card animate-in space-y-4 p-5" key={mat.id + stage}>
        {stage === "read" ? (
          <>
            <p className="text-sm font-medium text-fg-muted">שלב 1 · קראו בריכוז. אחר כך החומר יוסתר.</p>
            <h2 className="text-lg font-bold">{mat.title}</h2>
            <p className="leading-loose">{mat.text}</p>
            <Button onClick={() => (setAnswers([]), setMarks([]), setStage("answer"))}>
              <EyeOff className="h-4 w-4" /> הסתר — אני מוכן/ה
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm font-medium text-fg-muted">{stage === "answer" ? "שלב 2 · ענו מהזיכרון, בלי להציץ." : "שלב 3 · בדיקה"}</p>
            <ol className="space-y-3">
              {mat.questions.map((q, i) => (
                <li key={i} className="space-y-1.5">
                  <label className="block text-sm font-medium" htmlFor={`rq${i}`}>
                    {i + 1}. {q.q}
                  </label>
                  <div className="flex items-center gap-2">
                    <Input id={`rq${i}`} value={answers[i] ?? ""} onChange={(e) => setAnswers((a) => Object.assign([...a], { [i]: e.target.value }))} disabled={stage === "done"} />
                    {stage === "done" && (marks[i] ? <Check className="h-5 w-5 shrink-0 text-success" aria-label="נכון" /> : <X className="h-5 w-5 shrink-0 text-danger" aria-label="לא נכון" />)}
                  </div>
                  {stage === "done" && !marks[i] && (
                    <p className="text-sm">
                      <span className="text-fg-muted">התשובה: </span>
                      {q.answer}{" "}
                      {answers[i]?.trim() && (
                        <button type="button" className="text-xs text-primary underline" onClick={() => override(i)}>
                          כתבתי את זה במילים אחרות — סמן כנכון
                        </button>
                      )}
                    </p>
                  )}
                </li>
              ))}
            </ol>
            {stage === "answer" ? (
              <Button onClick={check}>בדיקה</Button>
            ) : (
              <div className="space-y-3">
                <Verdict ok={forgotten.length === 0} title={forgotten.length ? `נזכרת ב-${mat.questions.length - forgotten.length} מתוך ${mat.questions.length}` : "זכרת הכל!"}>
                  {forgotten.length > 0 && (
                    <>
                      <b>מה נשכח:</b>
                      <ul className="list-disc ps-5">{forgotten.map((q) => <li key={q.q}>{q.answer}</li>)}</ul>
                      <p className="mt-1 text-fg-muted">השאלות האלה יחזרו אליך בקרוב (חזרה מרווחת).</p>
                    </>
                  )}
                </Verdict>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => setStage("read")}>
                    <Eye className="h-4 w-4" /> לקרוא שוב
                  </Button>
                  <Button onClick={() => (setStage("answer"), setAnswers([]), setMarks([]))}>
                    <RotateCcw className="h-4 w-4" /> לנסות שוב מהזיכרון
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

type Node = { id: string; label: string; x: number; y: number };
/** Long names get a wider box. */
const nodeW = (n: Node) => Math.max(160, n.label.length * 13 + 28);
type Edge = { from: string; to: string; label: string };
const circle = (labels: string[]): Node[] => labels.map((l, i) => ({ id: `n${i}`, label: l, x: 500 + 360 * Math.cos((2 * Math.PI * i) / labels.length - Math.PI / 2), y: 500 + 380 * Math.sin((2 * Math.PI * i) / labels.length - Math.PI / 2) }));

/** Concept map builder: connect concepts with labelled arrows, check them against the expected map, or build a free map and save it. */
export function ConceptMapTrainer({ saved }: { saved: { id: string; title: string; nodes: Node[]; edges: Edge[] }[] }) {
  const toast = useToast();
  const p = usePractice("science", "concept_map");
  const [tpl, setTpl] = useState<MapTemplate | null>(CONCEPT_MAPS[0]);
  const [mapId, setMapId] = useState<string | undefined>();
  const [title, setTitle] = useState(CONCEPT_MAPS[0].title);
  const [nodes, setNodes] = useState<Node[]>(circle(CONCEPT_MAPS[0].nodes));
  const [edges, setEdges] = useState<Edge[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [pending, setPending] = useState<{ from: string; to: string } | null>(null);
  const [rel, setRel] = useState("");
  const [newNode, setNewNode] = useState("");
  const [checked, setChecked] = useState<null | { good: Edge[]; bad: Edge[]; missing: Edge[] }>(null);
  const [mine, setMine] = useState(saved);
  const drag = useRef<{ id: string; moved: boolean; x: number; y: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const label = (id: string) => byId.get(id)?.label ?? "";

  const load = (t: MapTemplate | null, m?: (typeof saved)[number]) => {
    // A saved map that was built on one of the ready topics can still be checked.
    const same = (x: MapTemplate) => m && x.nodes.length === m.nodes.length && x.nodes.every((l) => m.nodes.some((n) => n.label === l));
    setTpl(t ?? CONCEPT_MAPS.find(same) ?? null);
    setMapId(m?.id);
    setTitle(m?.title ?? t?.title ?? "מפה חדשה");
    setNodes(m?.nodes ?? (t ? circle(t.nodes) : []));
    setEdges(m?.edges ?? []);
    setSel(null);
    setPending(null);
    setChecked(null);
  };
  const tap = (id: string) => {
    if (drag.current?.moved) return;
    if (!sel) return setSel(id);
    if (sel === id) return setSel(null);
    setPending({ from: sel, to: id });
    setRel(tpl?.relations[0] ?? "");
    setSel(null);
  };
  const addEdge = () => {
    if (!pending || !rel.trim()) return;
    setEdges((e) => [...e.filter((x) => !(x.from === pending.from && x.to === pending.to)), { ...pending, label: rel.trim() }]);
    setPending(null);
    setChecked(null);
  };
  const point = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: Math.max(60, Math.min(940, ((e.clientX - r.left) / r.width) * 1000)), y: Math.max(40, Math.min(960, ((e.clientY - r.top) / r.height) * 1000)) };
  };
  const check = async () => {
    if (!tpl) return;
    const key = (e: Edge) => `${label(e.from)}|${label(e.to)}|${e.label}`;
    const want = new Set(tpl.edges.map((e) => `${e.from}|${e.to}|${e.label}`));
    const good = edges.filter((e) => want.has(key(e)));
    const bad = edges.filter((e) => !want.has(key(e)));
    const have = new Set(edges.map(key));
    const missing = tpl.edges.filter((e) => !have.has(`${e.from}|${e.to}|${e.label}`)).map((e) => ({ from: e.from, to: e.to, label: e.label }));
    setChecked({ good, bad, missing });
    const score = good.length / tpl.edges.length - bad.length * 0.05;
    await p.record({
      method: "concept_map",
      topic: tpl.title,
      itemKey: `science:map:${tpl.id}`,
      label: `מפת מושגים: ${tpl.title}`,
      correct: score >= 0.8,
      score: Math.max(0, Math.min(1, score)),
      hintsUsed: 0,
      mistake: score >= 0.8 ? null : { q: `מפת מושגים: ${tpl.title}`, given: `${good.length} קשרים נכונים, ${bad.length} שגויים`, right: missing.slice(0, 3).map((m) => `${m.from} ← ${m.label} ← ${m.to}`).join(" · ") },
    });
  };
  const save = async () => {
    if (saving) return;
    setSaving(true);
    const r = await saveConceptMap({ id: mapId, subject: "science", title, nodes: nodes.map((n) => ({ ...n, x: Math.round(n.x), y: Math.round(n.y) })), edges });
    setSaving(false);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    setMapId(r.data.id);
    setMine((m) => [{ id: r.data.id, title, nodes, edges }, ...m.filter((x) => x.id !== r.data.id)]);
    toast({ tone: "success", title: "המפה נשמרה" });
  };
  const isBad = (e: Edge) => checked?.bad.some((b) => b.from === e.from && b.to === e.to);

  return (
    <div className="space-y-4">
      <SessionBar answered={p.answered} correct={p.correct} streak={p.streak} goal={2} />
      <div className="flex flex-wrap items-center gap-1.5">
        {CONCEPT_MAPS.map((t) => (
          <Button key={t.id} size="sm" variant={tpl?.id === t.id && !mapId ? "primary" : "outline"} onClick={() => load(t)}>
            {t.title}
          </Button>
        ))}
        <Button size="sm" variant={!tpl && !mapId ? "primary" : "outline"} onClick={() => load(null)}>
          + מפה חופשית
        </Button>
        {mine.map((m) => (
          <Button key={m.id} size="sm" variant={mapId === m.id ? "primary" : "ghost"} onClick={() => load(null, m)}>
            📁 {m.title}
          </Button>
        ))}
      </div>
      <div className="card space-y-3 p-4">
        <p className="text-sm text-fg-muted">
          {sel ? `נבחר: "${label(sel)}" — עכשיו הקישו על המושג השני.` : "הקישו על מושג, ואז על מושג שני כדי לחבר ביניהם בחץ. אפשר לגרור מושגים."}
        </p>
        {sel && !tpl && (
          <Button
            size="sm"
            variant="ghost"
            className="text-danger"
            onClick={() => {
              setNodes((ns) => ns.filter((n) => n.id !== sel));
              setEdges((es) => es.filter((e) => e.from !== sel && e.to !== sel));
              setSel(null);
            }}
          >
            <Trash2 className="h-4 w-4" /> מחיקת המושג
          </Button>
        )}
        <div className="overflow-hidden rounded-2xl bg-subtle">
          <svg
            ref={svg}
            viewBox="0 0 1000 1000"
            className="aspect-square w-full max-h-[70vh] touch-none select-none"
            role="group"
            aria-label={`מפת מושגים: ${title}. ${edges.map((e) => `${label(e.from)} ${e.label} ${label(e.to)}`).join(". ")}`}
            onPointerMove={(e) => {
              if (!drag.current) return;
              // A finger always moves a little: only a real drag moves the concept, otherwise it is a tap.
              if (!drag.current.moved && Math.hypot(e.clientX - drag.current.x, e.clientY - drag.current.y) < 8) return;
              drag.current.moved = true;
              const pt = point(e);
              setNodes((ns) => ns.map((n) => (n.id === drag.current!.id ? { ...n, ...pt } : n)));
            }}
            onPointerUp={() => setTimeout(() => (drag.current = null), 0)}
            onPointerLeave={() => (drag.current = null)}
          >
            <defs>
              <marker id="arr" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill="var(--fg-muted)" />
              </marker>
            </defs>
            {edges.map((e, i) => {
              const a = byId.get(e.from), b = byId.get(e.to);
              if (!a || !b) return null;
              const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
              const x2 = b.x - (dx / d) * 70, y2 = b.y - (dy / d) * 40;
              const good = checked?.good.includes(e);
              return (
                <g key={i}>
                  <line x1={a.x} y1={a.y} x2={x2} y2={y2} stroke={good ? "var(--success)" : isBad(e) ? "var(--danger)" : "var(--fg-muted)"} strokeWidth={4} markerEnd="url(#arr)" />
                  <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 8} textAnchor="middle" fontSize={26} fill={good ? "var(--success)" : isBad(e) ? "var(--danger)" : "var(--fg)"} stroke="var(--bg-subtle)" strokeWidth={6} paintOrder="stroke">
                    {e.label}
                  </text>
                </g>
              );
            })}
            {nodes.map((n) => (
              <g
                key={n.id}
                role="button"
                tabIndex={0}
                aria-label={`מושג: ${n.label}${sel === n.id ? " (נבחר)" : ""}`}
                onPointerDown={(e) => {
                  (e.target as Element).setPointerCapture?.(e.pointerId);
                  drag.current = { id: n.id, moved: false, x: e.clientX, y: e.clientY };
                }}
                onClick={() => tap(n.id)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), tap(n.id))}
                className="cursor-pointer outline-none"
              >
                <rect x={n.x - nodeW(n) / 2} y={n.y - 32} width={nodeW(n)} height={64} rx={18} fill={sel === n.id ? "var(--primary)" : "var(--bg-elevated)"} stroke="var(--primary)" strokeWidth={sel === n.id ? 4 : 2} />
                <text x={n.x} y={n.y + 9} textAnchor="middle" fontSize={n.label.length > 9 ? 22 : 27} fontWeight={600} fill={sel === n.id ? "var(--primary-fg)" : "var(--fg)"}>
                  {n.label}
                </text>
              </g>
            ))}
          </svg>
        </div>
        {pending && (
          <div className="animate-in flex flex-wrap items-center gap-2 rounded-xl border border-primary/40 p-3">
            <span className="text-sm">
              <b>{label(pending.from)}</b> ←
            </span>
            {tpl ? (
              <select value={rel} onChange={(e) => setRel(e.target.value)} className="rounded-lg border border-border bg-elevated px-2 py-1.5 text-sm" aria-label="סוג הקשר">
                {tpl.relations.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            ) : (
              <Input value={rel} onChange={(e) => setRel(e.target.value)} maxLength={80} placeholder="הקשר (למשל: גורם ל)" className="max-w-48" aria-label="סוג הקשר" />
            )}
            <span className="text-sm">
              ← <b>{label(pending.to)}</b>
            </span>
            <Button size="sm" onClick={addEdge} disabled={!rel.trim()}>חיבור</Button>
            <Button size="sm" variant="ghost" onClick={() => setPending(null)}>ביטול</Button>
          </div>
        )}
        {!tpl && (
          <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), newNode.trim() && (setNodes((ns) => [...ns, { id: `n${Date.now()}`, label: newNode.trim().slice(0, 30), x: 500 + (Math.random() - 0.5) * 500, y: 500 + (Math.random() - 0.5) * 500 }]), setNewNode("")))}>
            <Input value={newNode} onChange={(e) => setNewNode(e.target.value)} placeholder="מושג חדש" aria-label="מושג חדש" className="max-w-56" />
            <Button type="submit" variant="outline" disabled={!newNode.trim()}>הוספה</Button>
          </form>
        )}
        {edges.length > 0 && (
          <ul className="space-y-1 text-sm">
            {edges.map((e, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className={cn(checked?.good.includes(e) && "text-success", isBad(e) && "text-danger")}>
                  {label(e.from)} ← {e.label} ← {label(e.to)}
                </span>
                <button type="button" aria-label="מחיקת הקשר" className="text-fg-subtle hover:text-danger" onClick={() => (setEdges((xs) => xs.filter((_, j) => j !== i)), setChecked(null))}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {tpl && (
            <Button onClick={check} disabled={!edges.length}>
              <Check className="h-4 w-4" /> בדיקת הקשרים
            </Button>
          )}
          <Input value={title} onChange={(e) => setTitle(e.target.value)} aria-label="שם המפה" maxLength={80} className="max-w-44" />
          <Button variant="outline" onClick={save} loading={saving} disabled={!nodes.length}>
            <Save className="h-4 w-4" /> שמירה
          </Button>
          {mapId && (
            <Button
              variant="ghost"
              onClick={async () => {
                if (!confirm(`למחוק את המפה "${title}"?`)) return;
                const r = await deleteConceptMap({ id: mapId });
                if (!r.ok) return toast({ tone: "error", title: r.error });
                setMine((m) => m.filter((x) => x.id !== mapId));
                load(CONCEPT_MAPS[0]);
              }}
            >
              <Trash2 className="h-4 w-4" /> מחיקה
            </Button>
          )}
        </div>
        {checked && tpl && (
          <Verdict ok={checked.missing.length === 0 && checked.bad.length === 0} title={`${checked.good.length} מתוך ${tpl.edges.length} קשרים נכונים`}>
            {checked.bad.length > 0 && <p>❌ {checked.bad.length} קשרים לא מדויקים (באדום) — בדקו את הכיוון או את סוג הקשר.</p>}
            {checked.missing.length > 0 && (
              <details className="mt-1">
                <summary className="cursor-pointer">הצג {checked.missing.length} קשרים שחסרים</summary>
                <ul className="list-disc ps-5">{checked.missing.map((m, i) => <li key={i}>{m.from} ← {m.label} ← {m.to}</li>)}</ul>
              </details>
            )}
          </Verdict>
        )}
      </div>
    </div>
  );
}
