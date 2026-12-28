"use client";
import { useToast } from "@/components/ui/toast";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Flame, Play, RotateCcw, X } from "lucide-react";
import { Markdown } from "@/components/markdown";
import { Input } from "@/components/ui/form";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import { reviewCard } from "@/server/actions/flashcards";
import { checkBreakQuestion, completeBreak, getFeedBatch, type BreakActivity, type FeedItem } from "@/server/actions/scroly";

type Outcome = { correct: boolean | null; answer?: string; explanation?: string };

export function LearningFeed() {
  const [items, setItems] = useState<(FeedItem & { uid: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Record<string, Outcome>>({});
  const [xp, setXp] = useState(0);
  const [index, setIndex] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const fetching = useRef(false);
  const toast = useToast();

  // What was shown in this round. When everything was shown, a new round starts and the same items may come again.
  const round = useRef({ n: 0, ids: [] as string[] });
  const load = useCallback(async () => {
    if (fetching.current) return;
    fetching.current = true;
    const r = await getFeedBatch({ exclude: round.current.ids });
    fetching.current = false;
    setLoading(false);
    if (!r.ok) return setError(r.error);
    // Pool exhausted: start a fresh round instead of showing an empty feed.
    if (!r.data.length && round.current.ids.length) {
      round.current = { n: round.current.n + 1, ids: [] };
      return load();
    }
    setError(null);
    const { n, ids } = round.current;
    const fresh = r.data.filter((x) => !ids.includes(x.id)).map((x) => ({ ...x, uid: `${n}:${x.id}` }));
    round.current.ids = [...ids, ...fresh.map((x) => x.id)];
    setItems((cur) => [...cur, ...fresh]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onScroll = () => {
    const el = box.current;
    if (!el) return;
    const i = Math.round(el.scrollTop / el.clientHeight);
    setIndex(i);
    if (i >= items.length - 3) void load();
  };
  const next = () => box.current?.scrollBy({ top: box.current.clientHeight, behavior: "smooth" });

  const record = async (id: string, activity: string, o: Outcome, gained = 0) => {
    setDone((d) => ({ ...d, [id]: o }));
    const r = await completeBreak({ activity, correct: o.correct });
    setXp((x) => x + gained + (r.ok ? r.data.xp : 0));
  };

  const answered = Object.values(done).filter((o) => o.correct !== null);
  const correct = answered.filter((o) => o.correct).length;

  return (
    <div className="fixed inset-0 z-[60] bg-[#0b0d16] text-white" dir="rtl">
      <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-3 px-4 pb-3 pt-[max(12px,env(safe-area-inset-top,0px))] bg-gradient-to-b from-black/60 to-transparent">
        <Link href="/scroly" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 backdrop-blur" aria-label="יציאה מהפיד">
          <X className="h-5 w-5" />
        </Link>
        <div className="flex items-center gap-2 text-sm tabular-nums" aria-live="polite">
          <span className="rounded-full bg-white/10 px-3 py-1.5 backdrop-blur">
            {correct}/{answered.length} נכון
          </span>
          <span dir="ltr" className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 backdrop-blur">
            <Flame className="h-4 w-4 text-amber-300" /> +{xp} XP
          </span>
        </div>
      </div>

      {loading && (
        <div className="grid h-full place-items-center">
          <Spinner className="h-8 w-8" />
        </div>
      )}
      {error && !items.length && (
        <div className="grid h-full place-content-center gap-4 px-6 text-center">
          <p role="alert">{error}</p>
          <button onClick={() => (setError(null), setLoading(true), void load())} className="rounded-2xl bg-white px-6 py-3 font-semibold text-[#17163a]">
            לנסות שוב
          </button>
        </div>
      )}

      <div ref={box} onScroll={onScroll} className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain scrollbar-thin" tabIndex={0} aria-label="פיד למידה">
        {items.map((it, i) => (
          <section key={it.uid} className="flex h-full snap-start snap-always overflow-y-auto px-5 pb-24 pt-20" aria-roledescription="שקופית" aria-label={`${i + 1} מתוך ${items.length}`}>
            <div className="m-auto w-full max-w-md">
              {it.kind === "video" ? (
                <VideoSlide it={it} active={index === i} watched={!!done[it.uid]} onWatched={() => record(it.uid, "video", { correct: null })} onNext={next} />
              ) : it.kind === "card" ? (
                <CardSlide it={it} outcome={done[it.uid]} onDone={async (ok) => {
                  const r = await reviewCard({ id: it.id, rating: ok ? 3 : 1 });
                  if (!r.ok) return toast({ tone: "error", title: r.error });
                  await record(it.uid, "card", { correct: ok }, r.data.xp);
                }} onNext={next} />
              ) : (
                <QuestionSlide it={it} outcome={done[it.uid]} onDone={(o) => record(it.uid, it.source, o)} onNext={next} />
              )}
            </div>
          </section>
        ))}
      </div>

      {items.length > 0 && index < items.length - 1 && !done[items[index]?.uid] && (
        <button onClick={next} className="absolute bottom-[max(16px,env(safe-area-inset-bottom,0px))] start-1/2 grid h-11 w-11 -translate-x-1/2 place-items-center rounded-full bg-white/10 backdrop-blur rtl:translate-x-1/2 animate-bounce motion-reduce:animate-none" aria-label="לשקופית הבאה">
          <ChevronDown className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}

const panel = "rounded-3xl border border-white/10 bg-gradient-to-br from-[#1d1a4d] via-[#17163a] to-[#0f2a2c] p-6 shadow-2xl";

const SUBJECT_LABEL = { physics: "פיזיקה", english: "אנגלית", math: "מתמטיקה" } as const;

/** A short verified video. Nothing loads from YouTube until the student taps play; leaving the slide stops it. */
function VideoSlide({ it, active, watched, onWatched, onNext }: { it: Extract<FeedItem, { kind: "video" }>; active: boolean; watched: boolean; onWatched: () => Promise<void>; onNext: () => void }) {
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!active) setPlaying(false);
  }, [active]);
  return (
    <div className={panel}>
      <div className="flex items-center justify-between gap-2 text-xs text-white/70">
        <span>🎬 סרטון קצר · {SUBJECT_LABEL[it.subject]} · {it.topic}</span>
        {it.length && <span dir="ltr">{it.length}</span>}
      </div>
      <div className="mt-3 aspect-video w-full overflow-hidden rounded-2xl bg-black">
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${it.youtubeId}?autoplay=1&playsinline=1&rel=0&modestbranding=1`}
            title={it.title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="h-full w-full"
          />
        ) : (
          <button onClick={() => setPlaying(true)} className="grid h-full w-full place-items-center bg-gradient-to-br from-white/5 to-white/15" aria-label={`ניגון: ${it.title}`}>
            <span className="grid h-16 w-16 place-items-center rounded-full bg-white text-[#17163a] shadow-xl">
              <Play className="h-7 w-7 translate-x-0.5 fill-current" />
            </span>
          </button>
        )}
      </div>
      <p className="mt-3 text-lg font-bold leading-snug" dir="ltr">
        {it.title}
      </p>
      <p className="text-xs text-white/60" dir="ltr">
        {it.channel} · YouTube
      </p>
      <p className="mt-2 text-sm text-white/85">{it.about}</p>
      {it.subject !== "math" && <p className="mt-1 text-xs text-white/60">הסרטון באנגלית — אפשר להפעיל כתוביות (CC) ביוטיוב.</p>}
      <div className="mt-5">
        {watched ? (
          <button onClick={onNext} className="w-full rounded-2xl bg-white/15 py-3 font-medium">
            נצפה ✓ · להמשך
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button disabled={busy} onClick={async () => (setBusy(true), await onWatched(), setBusy(false))} className="rounded-2xl bg-emerald-400 py-3 font-semibold text-emerald-950 disabled:opacity-50">
              צפיתי ✓
            </button>
            <button onClick={onNext} className="rounded-2xl bg-white/15 py-3 font-medium">
              דלג
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function CardSlide({ it, outcome, onDone, onNext }: { it: Extract<BreakActivity, { kind: "card" }>; outcome?: Outcome; onDone: (ok: boolean) => Promise<void>; onNext: () => void }) {
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className={panel}>
      <span className="text-xs text-white/60">כרטיסייה לחזרה</span>
      <p className="mt-3 min-h-24 whitespace-pre-wrap text-2xl font-bold leading-snug" dir="auto">
        {it.front}
      </p>
      {flipped && (
        <p className="mt-4 whitespace-pre-wrap rounded-2xl bg-white/10 p-4 text-lg" dir="auto">
          {it.back}
        </p>
      )}
      <div className="mt-6">
        {outcome ? (
          <button onClick={onNext} className="w-full rounded-2xl bg-white/15 py-3 font-medium">
            {outcome.correct ? "זכרת ✓" : "תחזור בקרוב"} · להמשך
          </button>
        ) : !flipped ? (
          <button onClick={() => setFlipped(true)} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3 font-semibold text-[#17163a]">
            <RotateCcw className="h-4 w-4" /> הצגת התשובה
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {[false, true].map((ok) => (
              <button key={String(ok)} disabled={busy} onClick={async () => (setBusy(true), await onDone(ok), setBusy(false))} className={cn("rounded-2xl py-3 font-semibold disabled:opacity-50", ok ? "bg-emerald-400 text-emerald-950" : "bg-white/15")}>
                {ok ? "זכרתי" : "לא זכרתי"}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function QuestionSlide({ it, outcome, onDone, onNext }: { it: Extract<BreakActivity, { kind: "question" }>; outcome?: Outcome; onDone: (o: Outcome) => Promise<void>; onNext: () => void }) {
  const [resp, setResp] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const check = async () => {
    if (busy || !resp.trim()) return;
    setBusy(true);
    const r = await checkBreakQuestion({ source: it.source, id: it.id, response: resp });
    if (!r.ok) toast({ tone: "error", title: r.error });
    else await onDone({ correct: r.data.correct, answer: r.data.answer, explanation: r.data.explanation });
    setBusy(false);
  };
  return (
    <div className={panel}>
      <span className="text-xs text-white/60">{it.source === "sat" ? "SAT" : "טריק מתמטי"}</span>
      <div className="mt-3 text-lg [&_*]:!text-white">
        <Markdown text={it.prompt} />
      </div>
      {it.type === "mcq" ? (
        <div className="mt-4 space-y-2">
          {it.options.map((o, i) => (
            <button key={i} disabled={!!outcome} onClick={() => setResp(String(i))} aria-pressed={resp === String(i)} className={cn("w-full rounded-2xl border-2 px-4 py-3 text-start text-[15px]", resp === String(i) ? "border-white bg-white/15" : "border-white/15")} dir="auto">
              {o}
            </button>
          ))}
        </div>
      ) : (
        <Input dir="ltr" disabled={!!outcome} value={resp} onChange={(e) => setResp(e.target.value)} onKeyDown={(e) => e.key === "Enter" && resp && !outcome && check()} placeholder="תשובה" aria-label="תשובה" className="mt-4 h-12 border-white/20 bg-white/10 text-lg text-white placeholder:text-white/40" />
      )}
      <div className="mt-5">
        {outcome ? (
          <div className="space-y-3">
            <div className={cn("flex items-center gap-2 rounded-2xl px-4 py-3 font-semibold", outcome.correct ? "bg-emerald-400/20 text-emerald-200" : "bg-rose-400/20 text-rose-200")}>
              {outcome.correct ? <Check className="h-5 w-5" /> : <X className="h-5 w-5" />}
              {outcome.correct ? "נכון!" : `התשובה: ${outcome.answer}`}
            </div>
            {outcome.explanation && <div className="text-sm text-white/80 [&_*]:!text-white/80"><Markdown text={outcome.explanation} /></div>}
            <button onClick={onNext} className="w-full rounded-2xl bg-white py-3 font-semibold text-[#17163a]">
              להמשך
            </button>
          </div>
        ) : (
          <button disabled={!resp.trim() || busy} onClick={check} className="w-full rounded-2xl bg-white py-3 font-semibold text-[#17163a] disabled:opacity-40">
            {busy ? "בודק…" : "בדיקה"}
          </button>
        )}
      </div>
    </div>
  );
}
