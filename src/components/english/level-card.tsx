"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Gauge, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Progress } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { LEVEL_HE, PLACEMENT, type Level } from "@/lib/domain/english-level";
import { savePlacement } from "@/server/actions/lessons";

export type LevelView = {
  level: Level | null;
  pct: number | null;
  coverage: number;
  topics: { id: string; name: string; score: number | null }[];
  weakest: { id: string; name: string; score: number | null } | null;
};

const TONE: Record<Level, "danger" | "warning" | "success"> = { beginner: "danger", intermediate: "warning", advanced: "success" };

/** "My level": built only from real answers, with what to study next. */
export function LevelCard({ view, onStudy }: { view: LevelView; onStudy: (lessonId: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="card p-4" aria-labelledby="lvl-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="lvl-title" className="flex items-center gap-2 text-base font-semibold">
            <Gauge className="h-4 w-4 text-primary" /> הרמה שלי באנגלית
          </h2>
          {view.level ? (
            <p className="mt-1 text-sm text-fg-muted">
              <Badge tone={TONE[view.level]}>{LEVEL_HE[view.level]}</Badge> <span className="ms-1">{view.pct}% בממוצע · לפי {view.coverage} מתוך 4 נושאים</span>
            </p>
          ) : (
            <p className="mt-1 text-sm text-fg-muted">עוד לא ידוע. בדיקת רמה קצרה (12 שאלות, כ-3 דקות) תראה מה הרמה שלך בכל נושא.</p>
          )}
        </div>
        <Button variant={view.level ? "outline" : "primary"} size="sm" onClick={() => setOpen(true)}>
          {view.level ? "בדיקת רמה מחדש" : "בדיקת רמה"}
        </Button>
      </div>
      {view.level && (
        <>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {view.topics.map((t) => (
              <div key={t.id} className="text-sm">
                <div className="mb-1 flex justify-between gap-2">
                  <span>{t.name}</span>
                  <span className="text-fg-muted">{t.score === null ? "לא נבדק" : `${t.score}%`}</span>
                </div>
                <Progress value={t.score ?? 0} />
              </div>
            ))}
          </div>
          {view.weakest && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-primary-soft p-3 text-sm">
              <span>
                הכי כדאי עכשיו: <b>{view.weakest.name}</b> {view.weakest.score === null ? "(עוד לא נבדק)" : `(${view.weakest.score}%)`}
              </span>
              <Button size="sm" variant="soft" onClick={() => onStudy(view.weakest!.id)}>לשיעור</Button>
            </div>
          )}
        </>
      )}
      <PlacementModal open={open} onClose={() => setOpen(false)} />
    </section>
  );
}

function PlacementModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<number[]>(() => PLACEMENT.map(() => -1));
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ pct: number; level: Level } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const q = PLACEMENT[i];
  const reset = () => {
    setI(0);
    setAnswers(PLACEMENT.map(() => -1));
    setShown(false);
    setResult(null);
    setError(null);
  };
  const close = () => {
    onClose();
    if (result) reset();
  };
  const choose = (o: number) => {
    if (shown) return;
    setAnswers((a) => a.map((x, k) => (k === i ? o : x)));
    setShown(true);
  };
  const next = async () => {
    if (i < PLACEMENT.length - 1) {
      setI(i + 1);
      setShown(false);
      return;
    }
    setBusy(true);
    setError(null);
    const r = await savePlacement({ answers });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setResult({ pct: r.data.pct, level: r.data.level });
    router.refresh();
  };
  return (
    <Modal open={open} onClose={close} title="בדיקת רמה באנגלית">
      {result ? (
        <div className="space-y-3 text-center">
          <div className="text-4xl font-extrabold">{result.pct}%</div>
          <Badge tone={TONE[result.level]}>{LEVEL_HE[result.level]}</Badge>
          <p className="text-sm text-fg-muted">הרמה נשמרה. מעכשיו השיעורים והמורה AI יותאמו אליה.</p>
          <Button onClick={close}>סגירה</Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span>שאלה {i + 1} מתוך {PLACEMENT.length}</span>
            <span>{["", "קלה", "בינונית", "קשה"][q.weight]}</span>
          </div>
          <Progress value={((i + (shown ? 1 : 0)) / PLACEMENT.length) * 100} />
          <p className="text-lg font-semibold" dir="auto">{q.q}</p>
          <div className="grid gap-2">
            {q.options.map((o, k) => {
              const picked = answers[i] === k;
              const right = shown && k === q.answer;
              const wrong = shown && picked && k !== q.answer;
              return (
                <button
                  key={k}
                  type="button"
                  dir="auto"
                  disabled={shown}
                  onClick={() => choose(k)}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-start text-sm transition-colors ${right ? "border-success bg-success/10 font-semibold" : wrong ? "border-danger bg-danger/10" : "border-border hover:bg-subtle"}`}
                >
                  {o}
                  {right && <Check className="h-4 w-4 text-success" />}
                  {wrong && <X className="h-4 w-4 text-danger" />}
                </button>
              );
            })}
          </div>
          {shown && <Alert tone={answers[i] === q.answer ? "success" : "warning"}>{q.explain}</Alert>}
          <div className="flex justify-between gap-2">
            <Button variant="ghost" onClick={() => { setAnswers((a) => a.map((x, k) => (k === i ? -1 : x))); setShown(true); }} disabled={shown}>
              לא יודע
            </Button>
            <Button onClick={next} disabled={!shown} loading={busy}>
              {i < PLACEMENT.length - 1 ? "הבאה" : "סיום"}
            </Button>
          </div>
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      )}
    </Modal>
  );
}
