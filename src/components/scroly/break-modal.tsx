"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, Smartphone, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { Markdown } from "@/components/markdown";
import { cn } from "@/lib/cn";
import { MOTIVATION } from "@/lib/scroly/platform";
import { checkBreakQuestion, completeBreak, getBreakActivity, skipBreak, type BreakActivity } from "@/server/actions/scroly";
import { reviewCard } from "@/server/actions/flashcards";

export function BreakModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone?: () => void }) {
  const toast = useToast();
  const [act, setAct] = useState<BreakActivity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [resp, setResp] = useState("");
  const [result, setResult] = useState<{ correct: boolean; answer: string; explanation: string } | null>(null);
  const [msg] = useState(() => MOTIVATION[Math.floor(Math.random() * MOTIVATION.length)]);

  useEffect(() => {
    if (!open) return;
    setAct(null);
    setFlipped(false);
    setResp("");
    setResult(null);
    setError(null);
    getBreakActivity({}).then((r) => (r.ok ? setAct(r.data) : setError(r.error)));
  }, [open]);

  const [busy, setBusy] = useState(false);
  const finish = async (correct: boolean | null) => {
    setBusy(true);
    const r = await completeBreak({ activity: act?.kind === "card" ? "card" : act?.kind === "question" ? act.source : "other", correct });
    setBusy(false);
    if (!r.ok) toast({ tone: "error", title: r.error });
    else toast({ tone: r.data.xp ? "xp" : "success", title: "הפסקת למידה הושלמה! 🎉", body: r.data.xp ? `+${r.data.xp} XP · ${r.data.today} הפסקות היום` : `${r.data.today} הפסקות היום` });
    onDone?.();
    onClose();
  };
  const rateCard = async (rating: 1 | 3) => {
    if (act?.kind !== "card" || busy) return;
    setBusy(true);
    const r = await reviewCard({ id: act.id, rating });
    setBusy(false);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    await finish(rating === 3);
  };
  const check = async () => {
    if (act?.kind !== "question" || busy) return;
    setBusy(true);
    const r = await checkBreakQuestion({ source: act.source, id: act.id, response: resp });
    setBusy(false);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    setResult(r.data);
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        // Closed after answering: the break was done, not skipped.
        if (result) return void finish(result.correct);
        void skipBreak({});
        onClose();
      }}
      title="הפסקת למידה קצרה"
      size="md"
    >
      <div className="flex items-center gap-2 rounded-xl bg-primary-soft px-3 py-2 text-sm text-primary mb-4">
        <Smartphone className="h-4 w-4 shrink-0" /> {msg}
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      {!act && !error && (
        <div className="grid place-items-center py-8">
          <Spinner />
        </div>
      )}
      {act?.kind === "card" && (
        <div className="text-center">
          <p className="text-lg font-semibold whitespace-pre-wrap" dir="auto">
            {act.front}
          </p>
          {flipped ? (
            <>
              <p className="mt-4 rounded-xl bg-subtle p-4 whitespace-pre-wrap" dir="auto">
                {act.back}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button variant="secondary" disabled={busy} onClick={() => rateCard(1)}>
                  לא זכרתי
                </Button>
                <Button disabled={busy} onClick={() => rateCard(3)}>זכרתי</Button>
              </div>
            </>
          ) : (
            <Button className="mt-5" onClick={() => setFlipped(true)}>
              הצגת התשובה
            </Button>
          )}
        </div>
      )}
      {act?.kind === "question" && (
        <div>
          <Markdown text={act.prompt} />
          {act.type === "mcq" ? (
            <div className="mt-3 space-y-2">
              {act.options.map((o, i) => (
                <button key={i} type="button" aria-pressed={resp === String(i)} disabled={!!result} onClick={() => setResp(String(i))} className={cn("w-full rounded-xl border-2 px-3 py-2 text-start text-sm", resp === String(i) ? "border-primary bg-primary-soft" : "border-border")} dir="auto">
                  {o}
                </button>
              ))}
            </div>
          ) : (
            <Input className="mt-3" dir="ltr" value={resp} disabled={!!result} maxLength={200} onKeyDown={(e) => e.key === "Enter" && !result && resp.trim() && void check()} onChange={(e) => setResp(e.target.value)} placeholder="תשובה" aria-label="תשובה" />
          )}
          {result ? (
            <div className="mt-4 space-y-3">
              <div className={cn("flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold", result.correct ? "bg-success-soft text-success" : "bg-danger-soft text-danger")}>
                {result.correct ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                {result.correct ? "נכון!" : `התשובה: ${result.answer}`}
              </div>
              <Markdown text={result.explanation} className="text-sm text-fg-muted" />
              <Button className="w-full" loading={busy} onClick={() => finish(result.correct)}>
                סיום ההפסקה
              </Button>
            </div>
          ) : (
            <Button className="mt-4 w-full" disabled={!resp.trim()} loading={busy} onClick={check}>
              בדיקה
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
}
