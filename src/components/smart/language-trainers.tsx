"use client";
import { useMemo, useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { ArrowLeft, Eye, RefreshCw, RotateCcw, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/cn";
import { AR_SENTENCES, AR_WORDS, EN_GRAMMAR, EN_READINGS, EN_WORDS, HE_CATEGORIES, HE_CATEGORY_Q, HE_CONNECTIVES, HE_TEST, type HeCategory } from "@/lib/smart/content";
import { checkSentence } from "@/server/actions/smart";
import { Rich, SessionBar, Verdict, matchesAny, sameText, shuffle, usePractice } from "./shared";

export type Review = { itemKey: string; dueAt: string; lapses: number; label: string };
const isDue = (r?: Review) => !!r && new Date(r.dueAt) <= new Date();

/** Orders items: due reviews first (most-forgotten first), then items never seen, then the rest. */
function order<T>(items: T[], key: (t: T) => string, reviews: Review[]) {
  const map = new Map(reviews.map((r) => [r.itemKey, r]));
  const due = items.filter((i) => isDue(map.get(key(i)))).sort((a, b) => (map.get(key(b))!.lapses - map.get(key(a))!.lapses));
  const fresh = shuffle(items.filter((i) => !map.has(key(i))));
  const later = items.filter((i) => map.has(key(i)) && !isDue(map.get(key(i)))).sort((a, b) => +new Date(map.get(key(a))!.dueAt) - +new Date(map.get(key(b))!.dueAt));
  return { list: [...due, ...fresh, ...later], dueCount: due.length };
}

export function ForgottenWords({ reviews }: { reviews: Review[] }) {
  const list = reviews.filter((r) => r.lapses > 0).sort((a, b) => b.lapses - a.lapses).slice(0, 20);
  if (!list.length) return null;
  return (
    <details className="card p-4">
      <summary className="cursor-pointer font-semibold">🧠 מילים שנשכחו ({list.length})</summary>
      <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
        {list.map((r) => (
          <li key={r.itemKey} className="flex justify-between gap-2 rounded-lg bg-subtle px-3 py-1.5">
            <span dir="auto">{r.label}</span>
            <span className="text-fg-muted">נשכח {r.lapses}×{isDue(r) ? " · לחזרה עכשיו" : ""}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

const enKey = (w: string) => `en:w:${w}`;
const arKey = (w: string) => `ar:w:${w}`;

/** English active recall: study a few words, hide them, recall the meaning and write a sentence. */
export function VocabRecall({ reviews }: { reviews: Review[] }) {
  const p = usePractice("english", "active_recall");
  // Words already practised here go to the end, so a new round brings new words.
  const seen = useRef(new Set<string>());
  const pickSet = () => {
    const { list } = order(EN_WORDS, (w) => enKey(w.w), reviews);
    const next = [...list.filter((w) => !seen.current.has(w.w)), ...list.filter((w) => seen.current.has(w.w))].slice(0, 6);
    next.forEach((w) => seen.current.add(w.w));
    return next;
  };
  const toast = useToast();
  const [set, setSet] = useState(pickSet);
  const [stage, setStage] = useState<"study" | "recall" | "sentence" | "done">("study");
  const [ans, setAns] = useState<string[]>([]);
  const [marks, setMarks] = useState<boolean[]>([]);
  const [sentence, setSentence] = useState("");
  const [fb, setFb] = useState<null | { used: boolean; ai: null | { ok: boolean; feedback: string; corrected: string } }>(null);
  const [busy, setBusy] = useState(false);
  const target = set[0];
  const check = async () => {
    const m = set.map((w, i) => (ans[i] ?? "").split(/[,/;]| או /).some((part) => matchesAny(part, w.he)));
    setMarks(m);
    setStage("sentence");
    await p.record(set.map((w, i) => ({ method: "active_recall", topic: w.topic, itemKey: enKey(w.w), label: `${w.w} = ${w.he[0]}`, correct: m[i], score: m[i] ? 1 : 0, hintsUsed: 0, mistake: m[i] ? null : { q: `מה פירוש ${w.w}?`, given: ans[i] || "(לא נזכרתי)", right: w.he.join(" / ") } })));
  };
  const sendSentence = async () => {
    setBusy(true);
    const r = await checkSentence({ word: target.w, sentence });
    setBusy(false);
    if (!r.ok) return void toast({ tone: "error", title: r.error });
    setFb(r.data);
    setStage("done");
    const ok = r.data.used && (r.data.ai?.ok ?? true);
    await p.record({ method: "active_recall", topic: "Writing", itemKey: `en:s:${target.w}`, label: `משפט עם ${target.w}`, correct: ok, score: ok ? 1 : r.data.used ? 0.5 : 0, hintsUsed: 0, mistake: ok ? null : { q: `משפט עם ${target.w}`, given: sentence, right: r.data.ai?.corrected || target.ex } });
  };
  return (
    <div className="space-y-4">
      <SessionBar answered={p.answered} correct={p.correct} streak={p.streak} goal={7} />
      <ForgottenWords reviews={reviews} />
      <div className="card animate-in space-y-4 p-5" key={stage}>
        {stage === "study" && (
          <>
            <p className="text-sm font-medium text-fg-muted">שלב 1 · למדו את 6 המילים. אחר כך הן יוסתרו.</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {set.map((w) => (
                <li key={w.w} className="rounded-xl bg-subtle p-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <b dir="ltr" className="text-lg">{w.w}</b>
                    <span>{w.he[0]}</span>
                  </div>
                  <p dir="ltr" className="text-sm text-fg-muted">{w.ex}</p>
                  {reviews.find((r) => r.itemKey === enKey(w.w) && isDue(r)) && <Badge tone="warning">⏰ לחזרה</Badge>}
                </li>
              ))}
            </ul>
            <Button onClick={() => setStage("recall")}>הסתר — אני מוכן/ה</Button>
          </>
        )}
        {stage !== "study" && (
          <>
            <p className="text-sm font-medium text-fg-muted">שלב 2 · מה הפירוש בעברית? (בלי להציץ)</p>
            <ol className="grid gap-3 sm:grid-cols-2">
              {set.map((w, i) => (
                <li key={w.w}>
                  <label className="mb-1 block font-semibold" dir="ltr" htmlFor={`vr${i}`}>{w.w}</label>
                  <Input id={`vr${i}`} value={ans[i] ?? ""} onChange={(e) => setAns((a) => Object.assign([...a], { [i]: e.target.value }))} disabled={stage !== "recall"} className={cn(stage !== "recall" && (marks[i] ? "border-success" : "border-danger"))} />
                  {stage !== "recall" && !marks[i] && <p className="mt-0.5 text-sm text-fg-muted">✗ {w.he.join(" / ")}</p>}
                </li>
              ))}
            </ol>
            {stage === "recall" && <Button onClick={check}>בדיקה</Button>}
          </>
        )}
        {(stage === "sentence" || stage === "done") && (
          <div className="space-y-2 border-t border-border pt-4">
            <p className="text-sm font-medium">שלב 3 · כתבו משפט משלכם באנגלית עם המילה <b dir="ltr">{target.w}</b></p>
            <Textarea dir="ltr" rows={2} maxLength={400} value={sentence} onChange={(e) => setSentence(e.target.value)} disabled={stage === "done"} aria-label="המשפט שלי" />
            {stage === "sentence" && <Button onClick={sendSentence} disabled={busy || sentence.trim().length < 3}>{busy ? "בודק…" : "בדיקת המשפט"}</Button>}
            {fb && (
              <Verdict ok={fb.used && (fb.ai?.ok ?? true)} title={!fb.used ? `המשפט לא כולל את המילה ${target.w}` : fb.ai ? (fb.ai.ok ? "משפט נכון!" : "כמעט — יש מה לתקן") : "המילה בשימוש ✓"}>
                {fb.ai?.feedback && <p>{fb.ai.feedback}</p>}
                {fb.ai && !fb.ai.ok && <p dir="ltr" className="mt-1 font-medium">{fb.ai.corrected}</p>}
                {!fb.ai && <p className="text-fg-muted">דוגמה: <span dir="ltr">{target.ex}</span></p>}
              </Verdict>
            )}
            {stage === "done" && (
              <Button onClick={() => (setSet(pickSet()), setStage("study"), setAns([]), setMarks([]), setSentence(""), setFb(null))}>
                <RefreshCw className="h-4 w-4" /> סבב חדש
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

type Card = { key: string; topic: string; front: React.ReactNode; back: React.ReactNode; label: string; fill?: { before: string; after: string; answer: string[]; why: string } };

/** Spaced repetition (English words + grammar, or Arabic words): due cards first; rating sets the next gap. */
export function LanguageSR({ lang, reviews }: { lang: "english" | "arabic"; reviews: Review[] }) {
  const p = usePractice(lang, "spaced_repetition");
  const cards: Card[] = useMemo(
    () =>
      lang === "english"
        ? [
            ...EN_WORDS.map((w) => ({ key: enKey(w.w), topic: w.topic, label: `${w.w} = ${w.he[0]}`, front: <span dir="ltr" className="text-3xl font-bold">{w.w}</span>, back: <><p className="text-2xl font-bold">{w.he.join(" / ")}</p><p dir="ltr" className="mt-2 text-fg-muted">{w.ex}</p></> })),
            ...EN_GRAMMAR.map((g) => ({ key: `en:g:${g.id}`, topic: g.topic, label: `${g.before} ___ ${g.after}`, front: null, back: null, fill: g })),
          ]
        : AR_WORDS.map((w) => ({ key: arKey(w.ar), topic: w.topic, label: `${w.ar} = ${w.he[0]}`, front: <><p lang="ar" dir="rtl" className="text-5xl font-bold leading-relaxed">{w.ar}</p><p className="mt-1 text-fg-muted">{w.tr}</p></>, back: <p className="text-2xl font-bold">{w.he.join(" / ")}</p> })),
    [lang],
  );
  const [{ list: first, dueCount }] = useState(() => order(cards, (c) => c.key, reviews));
  const [list, setList] = useState(first);
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [typed, setTyped] = useState("");
  const [fillOk, setFillOk] = useState<boolean | null>(null);
  const c = list[i % list.length];
  const rate = async (rating: 1 | 2 | 3 | 4) => {
    const correct = c.fill ? !!fillOk && rating > 1 : rating > 1;
    const given = typed;
    // The next card comes at once: a second press can't rate the same card twice.
    if (!correct) setList((xs) => [...xs.slice(0, i + 5), c, ...xs.slice(i + 5)]);
    setI((x) => x + 1);
    setFlipped(false);
    setTyped("");
    setFillOk(null);
    await p.record({ method: "spaced_repetition", topic: c.topic, itemKey: c.key, label: c.label, correct, score: correct ? (rating === 2 ? 0.7 : 1) : 0, hintsUsed: 0, rating: c.fill && !fillOk ? 1 : rating, mistake: correct ? null : { q: c.label, given: c.fill ? given : "שכחתי", right: c.fill ? c.fill.answer[0] : c.label } });
  };
  return (
    <div className="space-y-4">
      <SessionBar answered={p.answered} correct={p.correct} streak={p.streak} goal={Math.max(10, dueCount)} />
      <p className="text-sm text-fg-muted">{dueCount ? `⏰ ${dueCount} כרטיסים הגיע זמנם — הם ראשונים. ` : "אין חזרות שהגיע זמנן — ממשיכים עם כרטיסים חדשים. "}שכחתי ← חוזר עוד היום · קשה ← בקרוב · טוב/קל ← מרווח גדל.</p>
      <ForgottenWords reviews={reviews} />
      <div className="card animate-in grid min-h-72 place-items-center p-6 text-center" key={i}>
        {c.fill ? (
          <div className="w-full space-y-4">
            <Badge>{c.topic}</Badge>
            <p dir="ltr" className="text-xl">
              {c.fill.before} <span className="inline-block min-w-20 border-b-2 border-primary">{fillOk !== null ? c.fill.answer[0] : "\u00a0"}</span> {c.fill.after}
            </p>
            {fillOk === null ? (
              <form className="mx-auto flex max-w-sm gap-2" onSubmit={(e) => (e.preventDefault(), setFillOk(matchesAny(typed, c.fill!.answer)))}>
                <Input dir="ltr" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="ההשלמה" autoFocus />
                <Button type="submit" disabled={!typed.trim()}>בדיקה</Button>
              </form>
            ) : (
              <Verdict ok={fillOk}>{c.fill.why}</Verdict>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <Badge>{c.topic}</Badge>
            <div>{c.front}</div>
            {flipped ? <div className="animate-in border-t border-border pt-3">{c.back}</div> : <Button variant="soft" onClick={() => setFlipped(true)}><Eye className="h-4 w-4" /> הצג תשובה</Button>}
          </div>
        )}
      </div>
      {(flipped || fillOk !== null) && (
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="כמה קל היה?">
          {fillOk === false ? (
            <Button className="col-span-4" onClick={() => rate(1)}>הבא <ArrowLeft className="h-4 w-4 ltr:rotate-180" /></Button>
          ) : (
            ([
              [1, "שכחתי", "bg-danger-soft text-danger"],
              [2, "קשה", "bg-warning-soft"],
              [3, "טוב", "bg-success-soft"],
              [4, "קל", "bg-primary-soft text-primary"],
            ] as const).map(([r, l, cls]) => (
              <button key={r} type="button" onClick={() => rate(r)} className={cn("rounded-xl py-3 font-semibold transition-transform active:scale-95", cls)}>
                {l}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/** Arabic retrieval practice: Arabic → Hebrew (typed) and Hebrew → Arabic (choose), with no help. */
export function TranslateTrainer({ reviews }: { reviews: Review[] }) {
  const p = usePractice("arabic", "retrieval");
  const [{ list }] = useState(() => order(AR_WORDS, (w) => arKey(w.ar), reviews));
  const [i, setI] = useState(0);
  const w = list[i % list.length];
  // On the next pass over the list every word is asked in the other direction.
  const toHe = (i + (list.length % 2 ? 0 : Math.floor(i / list.length))) % 2 === 0;
  const opts = useMemo(() => shuffle([w, ...shuffle(AR_WORDS.filter((x) => x.ar !== w.ar && x.topic === w.topic)).concat(shuffle(AR_WORDS.filter((x) => x.ar !== w.ar))).filter((x, k, a) => a.findIndex((y) => y.ar === x.ar) === k).slice(0, 3)]), [w]);
  const [typed, setTyped] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [ok, setOk] = useState<boolean | null>(null);
  const answer = async (correct: boolean, given: string) => {
    setOk(correct);
    await p.record({ method: "retrieval", topic: w.topic, itemKey: arKey(w.ar), label: `${w.ar} = ${w.he[0]}`, correct, score: correct ? 1 : 0, hintsUsed: 0, mistake: correct ? null : { q: toHe ? `${w.ar} ← עברית` : `${w.he[0]} ← ערבית`, given, right: toHe ? w.he.join(" / ") : w.ar } });
  };
  const next = () => (setI((x) => x + 1), setTyped(""), setPicked(null), setOk(null));
  return (
    <div className="space-y-4">
      <SessionBar answered={p.answered} correct={p.correct} streak={p.streak} />
      <ForgottenWords reviews={reviews} />
      <div className="card animate-in space-y-4 p-6 text-center" key={i}>
        <Badge>{toHe ? "ערבית ← עברית" : "עברית ← ערבית"} · {w.topic}</Badge>
        {toHe ? (
          <>
            <p lang="ar" dir="rtl" className="text-5xl font-bold leading-relaxed">{w.ar}</p>
            <form className="mx-auto flex max-w-sm gap-2" onSubmit={(e) => (e.preventDefault(), ok === null && answer(matchesAny(typed, w.he), typed))}>
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="התרגום בעברית" disabled={ok !== null} autoFocus />
              {ok === null && <Button type="submit" disabled={!typed.trim()}>בדיקה</Button>}
            </form>
          </>
        ) : (
          <>
            <p className="text-3xl font-bold">{w.he[0]}</p>
            <div className="mx-auto grid max-w-md grid-cols-2 gap-2">
              {opts.map((o) => (
                <button key={o.ar} type="button" lang="ar" dir="rtl" disabled={ok !== null} onClick={() => (setPicked(o.ar), answer(o.ar === w.ar, o.ar))} className={cn("rounded-xl border py-3 text-2xl", ok === null ? "border-border hover:border-primary" : o.ar === w.ar ? "border-success bg-success-soft" : o.ar === picked ? "border-danger bg-danger-soft" : "border-border opacity-50")}>
                  {o.ar}
                </button>
              ))}
            </div>
          </>
        )}
        {ok !== null && (
          <>
            <Verdict ok={ok}>
              <span lang="ar" dir="rtl" className="text-xl">{w.ar}</span> ({w.tr}) = {w.he.join(" / ")}
            </Verdict>
            <Button onClick={next}>הבא <ArrowLeft className="h-4 w-4 ltr:rotate-180" /></Button>
          </>
        )}
      </div>
    </div>
  );
}

/** Arabic sentence building: put the Arabic words in order to say the Hebrew sentence. */
export function SentenceBuilder({ reviews }: { reviews: Review[] }) {
  const p = usePractice("arabic", "sentence_building");
  const [{ list }] = useState(() => order(AR_SENTENCES, (s) => `ar:s:${s.id}`, reviews));
  const [i, setI] = useState(0);
  const s = list[i % list.length];
  const [pool, setPool] = useState(() => shuffle(list[0].tiles.map((t, k) => ({ t, k }))));
  const [built, setBuilt] = useState<{ t: string; k: number }[]>([]);
  const [ok, setOk] = useState<boolean | null>(null);
  const [tries, setTries] = useState(0);
  const check = async () => {
    const words = built.map((b) => b.t);
    const good = s.accept.some((a) => a.length === words.length && a.every((x, j) => x === words[j]));
    setOk(good);
    setTries((t) => t + 1);
    // One result per sentence, also when the student keeps trying after seeing the answer.
    if (good ? tries <= 1 : tries === 1) await p.record({ method: "sentence_building", topic: "בניית משפטים", itemKey: `ar:s:${s.id}`, label: s.he, correct: good && tries === 0, score: good ? (tries === 0 ? 1 : 0.6) : 0, hintsUsed: tries, mistake: good && tries === 0 ? null : { q: s.he, given: words.join(" "), right: s.accept[0].join(" "), why: s.note } });
  };
  const next = () => {
    const n = list[(i + 1) % list.length];
    setI((x) => x + 1);
    setPool(shuffle(n.tiles.map((t, k) => ({ t, k }))));
    setBuilt([]);
    setOk(null);
    setTries(0);
  };
  return (
    <div className="space-y-4">
      <SessionBar answered={p.answered} correct={p.correct} streak={p.streak} goal={7} />
      <div className="card animate-in space-y-5 p-6" key={i}>
        <p className="text-sm text-fg-muted">בנו את המשפט בערבית (הקישו על המילים לפי הסדר — מימין לשמאל):</p>
        <p className="text-2xl font-bold">{s.he}</p>
        <div lang="ar" dir="rtl" className={cn("flex min-h-16 flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed p-3", ok === true ? "border-success bg-success-soft" : ok === false ? "border-danger" : "border-border")} aria-label="המשפט שבניתי">
          {built.map((b) => (
            <button key={b.k} type="button" disabled={ok === true} onClick={() => (setBuilt((x) => x.filter((y) => y.k !== b.k)), setPool((x) => [...x, b]), setOk(null))} className="smart-pop rounded-xl bg-primary px-3 py-2 text-2xl text-primary-fg">
              {b.t}
            </button>
          ))}
          {!built.length && <span className="text-sm text-fg-subtle" lang="he" dir="rtl">המשפט יופיע כאן</span>}
        </div>
        <div lang="ar" dir="rtl" className="flex flex-wrap gap-2">
          {pool.map((b) => (
            <button key={b.k} type="button" onClick={() => (setPool((x) => x.filter((y) => y.k !== b.k)), setBuilt((x) => [...x, b]), setOk(null))} className="rounded-xl border border-border bg-elevated px-3 py-2 text-2xl hover:border-primary">
              {b.t}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {ok !== true && <Button onClick={check} disabled={pool.length > 0 || ok === false}>בדיקה</Button>}
          {built.length > 0 && ok !== true && (
            <Button variant="ghost" onClick={() => (setPool(shuffle(s.tiles.map((t, k) => ({ t, k })))), setBuilt([]), setOk(null))}>
              <Undo2 className="h-4 w-4" /> מההתחלה
            </Button>
          )}
        </div>
        {ok !== null && (
          <Verdict ok={ok} title={ok ? "משפט נכון!" : tries >= 2 ? "התשובה:" : "עוד לא — נסו לסדר אחרת"}>
            {(ok || tries >= 2) && <p lang="ar" dir="rtl" className="text-xl">{s.accept[0].join(" ")}</p>}
            <p className="mt-1">💡 {s.note}</p>
          </Verdict>
        )}
        {(ok || tries >= 2) && <Button onClick={next}>המשפט הבא <ArrowLeft className="h-4 w-4 ltr:rotate-180" /></Button>}
      </div>
    </div>
  );
}

/** English immersion: read a real-style text, guess words from context, answer, write your own sentence. */
export function ImmersionTrainer() {
  const p = usePractice("english", "immersion");
  const toast = useToast();
  const [ri, setRi] = useState(0);
  const r = EN_READINGS[ri % EN_READINGS.length];
  const [picks, setPicks] = useState<(number | null)[]>([]);
  const [showWords, setShowWords] = useState(false);
  const [sentence, setSentence] = useState("");
  const [fb, setFb] = useState<null | { used: boolean; ai: null | { ok: boolean; feedback: string; corrected: string } }>(null);
  const [busy, setBusy] = useState(false);
  const choose = async (qi: number, oi: number) => {
    if (picks[qi] != null) return;
    setPicks((x) => Object.assign([...x], { [qi]: oi }));
    const q = r.questions[qi];
    await p.record({ method: "immersion", topic: "Reading", itemKey: `en:read:${r.id}:${qi}`, label: q.q, correct: oi === q.answer, score: oi === q.answer ? 1 : 0, hintsUsed: 0, mistake: oi === q.answer ? null : { q: q.q, given: q.options[oi], right: q.options[q.answer], why: q.why } });
  };
  const word = r.newWords[0].w;
  const send = async () => {
    setBusy(true);
    const res = await checkSentence({ word, sentence });
    setBusy(false);
    if (!res.ok) return void toast({ tone: "error", title: res.error });
    setFb(res.data);
    const ok = res.data.used && (res.data.ai?.ok ?? true);
    await p.record({ method: "immersion", topic: "Writing", itemKey: `en:s:${word}`, label: `משפט עם ${word}`, correct: ok, score: ok ? 1 : 0.4, hintsUsed: 0, mistake: ok ? null : { q: `משפט עם ${word}`, given: sentence, right: res.data.ai?.corrected ?? "" } });
  };
  return (
    <div className="space-y-4">
      <SessionBar answered={p.answered} correct={p.correct} streak={p.streak} goal={r.questions.length + 1} />
      <article className="card animate-in space-y-3 p-5" key={r.id}>
        <h2 dir="ltr" className="text-xl font-bold">{r.title}</h2>
        <p dir="ltr" lang="en" className="text-lg leading-loose">{r.text}</p>
        <p className="text-sm text-fg-muted">קראו פעם אחת עד הסוף בלי מילון. נסו לנחש מילים חדשות מההקשר.</p>
        {showWords ? (
          <ul className="flex flex-wrap gap-2 text-sm">
            {r.newWords.map((w) => <li key={w.w} className="rounded-lg bg-subtle px-2 py-1"><b dir="ltr">{w.w}</b> = {w.he}</li>)}
          </ul>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => setShowWords(true)}><Eye className="h-4 w-4" /> בדקו את הניחושים שלכם: מילים חדשות</Button>
        )}
      </article>
      <div className="card space-y-4 p-5">
        {r.questions.map((q, qi) => (
          <div key={qi} className="space-y-2">
            <p dir="ltr" className="font-medium">{qi + 1}. {q.q}</p>
            <div dir="ltr" className="grid gap-2 sm:grid-cols-2">
              {q.options.map((o, oi) => (
                <button key={oi} type="button" disabled={picks[qi] != null} onClick={() => choose(qi, oi)} className={cn("rounded-xl border px-3 py-2 text-start", picks[qi] == null ? "border-border hover:border-primary" : oi === q.answer ? "border-success bg-success-soft" : oi === picks[qi] ? "border-danger bg-danger-soft" : "border-border opacity-50")}>
                  {o}
                </button>
              ))}
            </div>
            {picks[qi] != null && <p dir="ltr" className="text-sm text-fg-muted">{q.why}</p>}
          </div>
        ))}
        <div className="space-y-2 border-t border-border pt-4">
          <p className="text-sm font-medium">כתבו משפט משלכם עם <b dir="ltr">{word}</b> ({r.newWords[0].he}):</p>
          <Textarea dir="ltr" rows={2} maxLength={400} value={sentence} onChange={(e) => setSentence(e.target.value)} disabled={!!fb} aria-label="המשפט שלי" />
          {!fb && <Button onClick={send} disabled={busy || sentence.trim().length < 3}>{busy ? "בודק…" : "בדיקה"}</Button>}
          {fb && (
            <Verdict ok={fb.used && (fb.ai?.ok ?? true)} title={!fb.used ? `המשפט לא כולל את ${word}` : fb.ai ? (fb.ai.ok ? "משפט נכון!" : "כמעט") : "המילה בשימוש ✓"}>
              {fb.ai?.feedback}
              {fb.ai && !fb.ai.ok && <p dir="ltr" className="mt-1 font-medium">{fb.ai.corrected}</p>}
            </Verdict>
          )}
        </div>
        {picks.filter((x) => x != null).length === r.questions.length && (
          <Button disabled={busy} onClick={() => (setRi((x) => x + 1), setPicks([]), setShowWords(false), setSentence(""), setFb(null))}>
            <RefreshCw className="h-4 w-4" /> טקסט הבא
          </Button>
        )}
      </div>
    </div>
  );
}

/** Hebrew classification: sort connectives into logical relations. */
export function ClassifyTrainer({ reviews }: { reviews: Review[] }) {
  const p = usePractice("hebrew", "classification");
  const [{ list }, setList] = useState(() => order(HE_CONNECTIVES, (c) => `he:conn:${c.w}`, reviews));
  const [i, setI] = useState(0);
  const [round, setRound] = useState<{ w: string; ok: boolean }[]>([]);
  const [picked, setPicked] = useState<HeCategory | null>(null);
  const roundSize = 10;
  const c = list[i % list.length];
  const done = round.length >= roundSize;
  const choose = async (cat: HeCategory) => {
    if (picked) return;
    setPicked(cat);
    const ok = cat === c.cat;
    setRound((r) => [...r, { w: c.w, ok }]);
    await p.record({ method: "classification", topic: c.cat, itemKey: `he:conn:${c.w}`, label: `${c.w} ← ${c.cat}`, correct: ok, score: ok ? 1 : 0, hintsUsed: 0, mistake: ok ? null : { q: `לאיזה יחס שייכת "${c.w}"?`, given: cat, right: c.cat, why: `${c.cat} עונה על: ${HE_CATEGORY_Q[c.cat]}` } });
  };
  return (
    <div className="space-y-4">
      <SessionBar answered={p.answered} correct={p.correct} streak={p.streak} goal={roundSize} />
      {!done ? (
        <div className="card animate-in space-y-5 p-6 text-center" key={i}>
          <p className="text-sm text-fg-muted">לאיזה יחס לוגי שייכת מילת הקישור? ({round.length + 1}/{roundSize})</p>
          <p className="smart-pop text-4xl font-bold">{c.w}</p>
          <div className="grid gap-2 sm:grid-cols-5">
            {HE_CATEGORIES.map((cat) => (
              <button key={cat} type="button" onClick={() => choose(cat)} disabled={!!picked} className={cn("rounded-2xl border p-3 transition-colors", !picked ? "border-border hover:border-primary hover:bg-primary-soft" : cat === c.cat ? "border-success bg-success-soft" : cat === picked ? "border-danger bg-danger-soft" : "border-border opacity-50")}>
                <div className="font-bold">{cat}</div>
                <div className="text-xs text-fg-muted">{HE_CATEGORY_Q[cat]}</div>
              </button>
            ))}
          </div>
          {picked && (
            <>
              <Verdict ok={picked === c.cat}>
                &quot;{c.w}&quot; = <b>{c.cat}</b> — {HE_CATEGORY_Q[c.cat]}
              </Verdict>
              <Button onClick={() => (setI((x) => x + 1), setPicked(null))}>הבאה <ArrowLeft className="h-4 w-4 ltr:rotate-180" /></Button>
            </>
          )}
        </div>
      ) : (
        <div className="card animate-in space-y-4 p-6">
          <h2 className="text-lg font-bold">סיכום הסבב: {round.filter((r) => r.ok).length}/{roundSize}</h2>
          <div className="grid gap-2 sm:grid-cols-5">
            {HE_CATEGORIES.map((cat) => (
              <div key={cat} className="rounded-xl bg-subtle p-3">
                <b>{cat}</b>
                <ul className="mt-1 text-sm">{HE_CONNECTIVES.filter((x) => x.cat === cat).map((x) => <li key={x.w} className={cn(round.find((r) => r.w === x.w)?.ok === false && "font-bold text-danger")}>{x.w}</li>)}</ul>
              </div>
            ))}
          </div>
          <p className="text-sm text-fg-muted">באדום: מילים שטעית בהן — הן יחזרו ראשונות בסבב הבא.</p>
          <Button onClick={() => (setList((prev) => {
                const rank = (w: string) => (round.some((r) => r.w === w && !r.ok) ? 0 : round.some((r) => r.w === w) ? 2 : 1);
                return { ...prev, list: shuffle(HE_CONNECTIVES).sort((a, b) => rank(a.w) - rank(b.w)) };
              }), setI(0), setRound([]), setPicked(null))}>
            <RotateCcw className="h-4 w-4" /> סבב חדש
          </Button>
        </div>
      )}
    </div>
  );
}

const catOf = (w: string): HeCategory | null => {
  if (/^אף על פי כן/.test(w)) return "ויתור";
  const x = HE_CONNECTIVES.find((c) => sameText(c.w, w) || sameText(c.w.replace(/ ש$/, ""), w.replace(/ ש$/, "")) || w.startsWith(c.w));
  return x?.cat ?? null;
};

/** Hebrew practice test: a short exam with no hints, then a breakdown of mistakes by relation. */
export function PracticeTest() {
  const p = usePractice("hebrew", "practice_testing");
  const [qs, setQs] = useState(() => shuffle(HE_TEST).slice(0, 8));
  const [ans, setAns] = useState<(number | null)[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const submit = async () => {
    setSubmitted(true);
    await p.record(qs.map((q, i) => ({ method: "practice_testing", topic: q.cat, itemKey: `he:test:${q.id}`, label: q.sentence, correct: ans[i] === q.answer, score: ans[i] === q.answer ? 1 : 0, hintsUsed: 0, mistake: ans[i] === q.answer ? null : { q: q.sentence, given: ans[i] == null ? "(לא נענה)" : q.options[ans[i]!], right: q.options[q.answer], why: q.why } })));
  };
  const score = qs.filter((q, i) => ans[i] === q.answer).length;
  const confusions = qs
    .map((q, i) => ({ want: q.cat, empty: ans[i] == null, got: ans[i] == null ? null : catOf(q.options[ans[i]!]) }))
    .filter((x) => x.got !== x.want)
    .reduce<Record<string, number>>((m, x) => ((m[`${x.want}|${x.got ?? (x.empty ? "empty" : "other")}`] = (m[`${x.want}|${x.got ?? (x.empty ? "empty" : "other")}`] ?? 0) + 1), m), {});
  return (
    <div className="space-y-4">
      <SessionBar answered={p.answered} correct={p.correct} streak={p.streak} goal={qs.length} />
      <div className="card space-y-5 p-5">
        <p className="text-sm text-fg-muted">מבחן תרגול: {qs.length} שאלות, בלי רמזים. בחרו את מילת הקישור המתאימה. בסוף — ציון וניתוח טעויות.</p>
        {qs.map((q, i) => (
          <fieldset key={q.id} className="space-y-2">
            <legend className="font-medium">{i + 1}. <Rich text={q.sentence.replace("___", "**_____**")} /></legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {q.options.map((o, oi) => (
                <button key={oi} type="button" disabled={submitted} aria-pressed={ans[i] === oi} onClick={() => setAns((a) => Object.assign([...a], { [i]: oi }))} className={cn("rounded-xl border px-3 py-2 text-sm", !submitted ? (ans[i] === oi ? "border-primary bg-primary-soft font-semibold" : "border-border hover:bg-subtle") : oi === q.answer ? "border-success bg-success-soft font-semibold" : ans[i] === oi ? "border-danger bg-danger-soft" : "border-border opacity-50")}>
                  {o}
                </button>
              ))}
            </div>
            {submitted && ans[i] !== q.answer && <p className="text-sm text-fg-muted">✗ {q.why}</p>}
          </fieldset>
        ))}
        {!submitted ? (
          <Button onClick={submit} disabled={ans.filter((x) => x != null).length < qs.length}>הגשת המבחן ({ans.filter((x) => x != null).length}/{qs.length})</Button>
        ) : (
          <div className="space-y-3">
            <Verdict ok={score >= qs.length * 0.8} title={`ציון: ${Math.round((score / qs.length) * 100)} (${score}/${qs.length})`}>
              {Object.keys(confusions).length ? (
                <>
                  <b>ניתוח טעויות:</b>
                  <ul className="list-disc ps-5">
                    {Object.entries(confusions).map(([k, n]) => {
                      const [want, got] = k.split("|");
                      return <li key={k}>היה צריך <b>{want}</b> ({HE_CATEGORY_Q[want as HeCategory]}), {got === "empty" ? "והשאלה נשארה בלי תשובה" : <>ובחרת {got === "other" ? "מילה מיחס אחר" : <b>{got}</b>}</>} — {n === 1 ? "פעם אחת" : `${n} פעמים`}</li>;
                    })}
                  </ul>
                  <p className="mt-1">💡 כדאי לתרגל את היחסים האלה בשיטת &quot;מיון וסיווג&quot; או להסביר אותם בשיטת פיינמן.</p>
                </>
              ) : (
                "אין טעויות — מצוין!"
              )}
            </Verdict>
            <Button onClick={() => (setQs(shuffle(HE_TEST).slice(0, 8)), setAns([]), setSubmitted(false))}>
              <RotateCcw className="h-4 w-4" /> מבחן חדש
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
