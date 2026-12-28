"use client";
import { useRef, useState } from "react";
import { Eye, PartyPopper } from "lucide-react";
import { Button, LinkButton } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { Progress } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { reviewCard } from "@/server/actions/flashcards";
import { logMethodTime } from "@/server/actions/methods";
import { cn } from "@/lib/cn";

type Card = { id: string; front: string; back: string };

export function RecallSession({ cards, topicId }: { cards: Card[]; topicId: string | null }) {
  const toast = useToast();
  const [i, setI] = useState(0);
  const [answer, setAnswer] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState({ good: 0, total: 0, xp: 0 });
  const started = useRef(Date.now());
  const done = i >= cards.length;
  const card = cards[i];

  const [busy, setBusy] = useState(false);
  const rate = async (rating: 1 | 2 | 3 | 4) => {
    if (busy) return;
    setBusy(true);
    const r = await reviewCard({ id: card.id, rating });
    setBusy(false);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    const s = { good: score.good + (rating >= 3 ? 1 : 0), total: score.total + 1, xp: score.xp + r.data.xp };
    setScore(s);
    setAnswer("");
    setRevealed(false);
    setI(i + 1);
    if (i + 1 >= cards.length) {
      const sec = Math.round((Date.now() - started.current) / 1000);
      if (sec >= 60) {
        const l = await logMethodTime({ method: "active_recall", topicId, durationSec: Math.min(36000, sec) });
        if (l.ok) setScore({ ...s, xp: s.xp + l.data.xp });
      }
    }
  };

  if (done)
    return (
      <div className="card p-10 text-center animate-pop">
        <PartyPopper className="mx-auto h-10 w-10 text-primary" />
        <h2 className="mt-3 text-xl font-bold">
          שלפת נכון {score.good} מתוך {score.total}
        </h2>
        <p className="mt-1 text-sm text-fg-muted">+{score.xp} XP · הכרטיסיות תוזמנו מחדש לפי התשובות שלך.</p>
        <div className="mt-5 flex justify-center gap-2">
          <LinkButton href="/coach" variant="outline">להמשך התוכנית</LinkButton>
          <LinkButton href={`/methods/blurting${topicId ? `?topic=${topicId}` : ""}`}>Blurting על הנושא</LinkButton>
        </div>
      </div>
    );

  return (
    <div className="space-y-4">
      <Progress value={(i / cards.length) * 100} label="התקדמות" />
      <div className="card p-6">
        <div className="text-xs text-fg-subtle mb-2">
          {i + 1}/{cards.length}
        </div>
        <p className="text-lg font-semibold whitespace-pre-wrap" dir="auto">
          {card.front}
        </p>
        <Textarea value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="כתבו את התשובה מהזיכרון לפני שחושפים…" className="mt-4 min-h-28" dir="auto" disabled={revealed} aria-label="התשובה שלי" autoFocus />
        {!revealed ? (
          <Button className="mt-4" onClick={() => setRevealed(true)}>
            <Eye className="h-4 w-4" /> חשיפת התשובה
          </Button>
        ) : (
          <div className="mt-4 space-y-3 animate-fade-in">
            <div className="rounded-xl bg-success-soft/60 p-4">
              <div className="text-xs text-fg-muted mb-1">התשובה הנכונה</div>
              <p className="whitespace-pre-wrap" dir="auto">
                {card.back}
              </p>
            </div>
            <p className="text-sm font-medium">עד כמה צדקת?</p>
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  [1, "לא ידעתי", "bg-danger-soft text-danger"],
                  [2, "חלקית", "bg-warning-soft text-warning"],
                  [3, "ידעתי", "bg-success-soft text-success"],
                  [4, "בקלות", "bg-primary-soft text-primary"],
                ] as const
              ).map(([r, l, cls]) => (
                <button key={r} type="button" disabled={busy} onClick={() => rate(r)} className={cn("rounded-xl py-3 text-sm font-semibold", cls)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
