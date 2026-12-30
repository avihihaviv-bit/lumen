"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Keyboard, PartyPopper, RotateCcw } from "lucide-react";
import { Button, LinkButton } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatInterval, previewIntervals, schedule, type CardState, type Rating } from "@/lib/domain/srs";
import { finishReviewSession, reviewCard } from "@/server/actions/flashcards";

export type ReviewCard = { id: string; front: string; back: string; imageUrl: string | null; state: string; intervalDays: number; ease: number; reps: number; lapses: number; topicName: string | null };

const RATINGS: { r: Rating; label: string; cls: string }[] = [
  { r: 1, label: "שכחתי", cls: "bg-danger-soft text-danger hover:brightness-95" },
  { r: 2, label: "קשה", cls: "bg-warning-soft text-warning hover:brightness-95" },
  { r: 3, label: "טוב", cls: "bg-success-soft text-success hover:brightness-95" },
  { r: 4, label: "קל", cls: "bg-primary-soft text-primary hover:brightness-95" },
];

export function ReviewSession({ cards, topicId, subjectId }: { cards: ReviewCard[]; topicId?: string; subjectId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [queue, setQueue] = useState<ReviewCard[]>(cards);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState({ reviewed: 0, again: 0, xp: 0 });
  const [done, setDone] = useState(cards.length === 0);
  const [summaryXp, setSummaryXp] = useState<number | null>(null);
  const startedAt = useRef(Date.now());
  const total = useRef(cards.length);
  const card = queue[0];

  const log = useCallback(
    (reviewed: number) => finishReviewSession({ minutes: Math.min(300, Math.round((Date.now() - startedAt.current) / 60000)), reviewed, topicId: topicId ?? null, subjectId: subjectId ?? null }),
    [topicId, subjectId],
  );
  const finish = useCallback(
    async (reviewed: number) => {
      setDone(true);
      const r = await log(reviewed);
      setSummaryXp(r.ok ? r.data.xp : 0);
      if (!r.ok) toast({ tone: "error", title: "זמן הלמידה לא נשמר", body: r.error });
      router.refresh();
    },
    [router, log, toast],
  );

  const rate = useCallback(
    async (rating: Rating) => {
      if (!card || busy) return;
      setBusy(true);
      const r = await reviewCard({ id: card.id, rating });
      setBusy(false);
      if (!r.ok) {
        toast({ tone: "error", title: r.error });
        return;
      }
      const next = queue.slice(1);
      // Forgotten cards come back at the end of this session.
      if (rating === 1) {
        const { state, intervalDays, ease, reps, lapses } = schedule({ ...card, state: card.state as CardState }, 1);
        next.push({ ...card, state, intervalDays, ease, reps, lapses });
        total.current += 1;
      }
      const s = { reviewed: stats.reviewed + 1, again: stats.again + (rating === 1 ? 1 : 0), xp: stats.xp + r.data.xp };
      setStats(s);
      setFlipped(false);
      setQueue(next);
      if (!next.length) void finish(s.reviewed);
    },
    [card, busy, queue, stats, finish, toast],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (done || e.repeat || e.ctrlKey || e.metaKey || e.altKey || el.closest?.("input, textarea, select, dialog")) return;
      if (e.code === "Space" || e.key === "Enter") {
        // A focused button or link keeps its own Enter and Space.
        if (flipped && el.closest?.("a, button")) return;
        if (el.closest?.("a")) return;
      }
      if (e.code === "Space" || e.key === "Enter") {
        e.preventDefault();
        if (!flipped) setFlipped(true);
      } else if (flipped && ["1", "2", "3", "4"].includes(e.key)) rate(Number(e.key) as Rating);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flipped, rate, done]);

  if (done) {
    if (stats.reviewed === 0)
      return (
        <div className="card p-10 text-center max-w-lg mx-auto animate-fade-in">
          <CheckCircle2 className="mx-auto h-12 w-12 text-success" />
          <h2 className="mt-4 text-xl font-bold">אין כרטיסיות לחזרה כרגע</h2>
          <p className="mt-2 text-sm text-fg-muted">הכל מעודכן. הכרטיסיות הבאות יופיעו כשיגיע הזמן שלהן.</p>
          <div className="mt-6 flex justify-center gap-2">
            <LinkButton href="/flashcards" variant="outline">לכל הכרטיסיות</LinkButton>
            <LinkButton href="/dashboard">ללוח הבקרה</LinkButton>
          </div>
        </div>
      );
    const acc = Math.round(((stats.reviewed - stats.again) / stats.reviewed) * 100);
    return (
      <div className="card p-10 text-center max-w-lg mx-auto animate-pop">
        <PartyPopper className="mx-auto h-12 w-12 text-primary" />
        <h2 className="mt-4 text-xl font-bold">סיימת את החזרה!</h2>
        <div className="mt-6 grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-subtle p-3">
            <div className="text-2xl font-bold">{stats.reviewed}</div>
            <div className="text-xs text-fg-muted">חזרות</div>
          </div>
          <div className="rounded-xl bg-subtle p-3">
            <div className="text-2xl font-bold">{acc}%</div>
            <div className="text-xs text-fg-muted">זכרת</div>
          </div>
          <div className="rounded-xl bg-primary-soft p-3 text-primary">
            <div className="text-2xl font-bold">+{stats.xp + (summaryXp ?? 0)}</div>
            <div className="text-xs">XP</div>
          </div>
        </div>
        <p className="mt-4 text-sm text-fg-muted">
          {acc >= 85 ? "זיכרון מצוין. המרווחים יגדלו בהתאם." : acc >= 65 ? "עבודה טובה. כרטיסיות שנשכחו יחזרו בקרוב." : "הרבה כרטיסיות נשכחו — זה בדיוק מה שחזרה מרווחת מתקנת. נסו לחזור כל יום."}
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <LinkButton href="/flashcards" variant="outline">לכל הכרטיסיות</LinkButton>
          <LinkButton href="/coach">להמשך התוכנית</LinkButton>
        </div>
      </div>
    );
  }

  const prev = previewIntervals({ state: card.state as "new", intervalDays: card.intervalDays, ease: card.ease, reps: card.reps, lapses: card.lapses });
  const progress = ((total.current - queue.length) / total.current) * 100;

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-4 flex items-center gap-3">
        <Progress value={progress} className="flex-1" label="התקדמות בחזרה" />
        <span className="text-sm tabular-nums text-fg-muted">
          {total.current - queue.length}/{total.current}
        </span>
      </div>
      {/* A new card is a new element: turning back would show its answer for a moment. */}
      <div className="flip" key={stats.reviewed}>
        <div className={cn("flip-inner min-h-72", flipped && "flipped")}>
          <button type="button" tabIndex={flipped ? -1 : 0} aria-hidden={flipped} onClick={() => setFlipped(true)} className="flip-face card w-full min-h-72 p-8 flex flex-col items-center justify-center text-center">
            {card.topicName && <span className="mb-4 text-xs text-fg-subtle">{card.topicName}</span>}
            <p className="text-xl font-semibold whitespace-pre-wrap leading-relaxed" dir="auto">
              {card.front}
            </p>
            {card.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={card.imageUrl} alt="" className="mt-4 max-h-40 rounded-lg" />
            )}
            <span className="mt-6 text-xs text-fg-subtle">נסו להיזכר לפני שהופכים · רווח / לחיצה</span>
          </button>
          <div className="flip-face flip-back card min-h-72 p-8 flex flex-col items-center justify-center text-center overflow-y-auto" aria-hidden={!flipped}>
            <p className="text-sm text-fg-subtle mb-2 whitespace-pre-wrap" dir="auto">
              {card.front}
            </p>
            <div className="h-px w-16 bg-border my-3" />
            <p className="text-lg whitespace-pre-wrap leading-relaxed" dir="auto">
              {card.back}
            </p>
          </div>
        </div>
      </div>
      <div className="mt-5 min-h-20">
        {flipped ? (
          <div className="grid grid-cols-4 gap-2 animate-fade-in">
            {RATINGS.map((b) => (
              <button key={b.r} disabled={busy} onClick={() => rate(b.r)} className={cn("rounded-xl py-3 text-center transition-all disabled:opacity-50", b.cls)}>
                <div className="font-semibold text-sm">{b.label}</div>
                <div className="text-[11px] opacity-80">{formatInterval(prev[b.r])}</div>
              </button>
            ))}
          </div>
        ) : (
          <Button size="lg" className="w-full" onClick={() => setFlipped(true)}>
            <RotateCcw className="h-4 w-4" /> הצגת התשובה
          </Button>
        )}
      </div>
      <p className="mt-4 hidden sm:flex items-center justify-center gap-1.5 text-xs text-fg-subtle">
        <Keyboard className="h-3.5 w-3.5" /> רווח להפיכה · 1-4 לדירוג
      </p>
      <div className="mt-4 text-center">
        <Link href="/flashcards" className="hit inline-block px-3 py-2 text-xs text-fg-muted hover:text-fg" onClick={() => stats.reviewed > 0 && void log(stats.reviewed)}>
          סיום מוקדם
        </Link>
      </div>
    </div>
  );
}
