"use client";
import { useEffect, useRef, useState } from "react";
import { BookOpen, EyeOff, Sparkles, CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/form";
import { Alert, Badge, Progress } from "@/components/ui/misc";
import { Markdown } from "@/components/markdown";
import { useToast } from "@/components/ui/toast";
import { submitBlurting } from "@/server/actions/methods";
import { cn } from "@/lib/cn";

type Mat = { id: string; title: string; content: string };
type Result = Awaited<ReturnType<typeof submitBlurting>> extends infer R ? (R extends { ok: true; data: infer D } ? D : never) : never;

export function Blurting({ topicId, topicName, materials }: { topicId: string | null; topicName: string | null; materials: Mat[] }) {
  const toast = useToast();
  const [step, setStep] = useState<"study" | "write" | "result">("study");
  const [source, setSource] = useState((materials[0]?.content ?? "").slice(0, 60000));
  const [recall, setRecall] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [studySec, setStudySec] = useState(0);
  const started = useRef(Date.now());
  const writeStarted = useRef(0);
  useEffect(() => {
    if (step !== "study") return;
    const i = setInterval(() => setStudySec(Math.round((Date.now() - started.current) / 1000)), 1000);
    return () => clearInterval(i);
  }, [step]);

  const submit = async () => {
    setLoading(true);
    const r = await submitBlurting({ topicId, source, recall, durationSec: Math.min(36000, Math.round((Date.now() - started.current) / 1000)) });
    setLoading(false);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    setResult(r.data);
    setStep("result");
    if (r.data.xp) toast({ tone: "xp", title: `+${r.data.xp} XP`, body: "על מפגש Blurting" });
  };

  return (
    <div className="space-y-4">
      <ol className="flex gap-2 text-sm">
        {[
          ["study", "1. לומדים"],
          ["write", "2. כותבים מהזיכרון"],
          ["result", "3. משווים"],
        ].map(([k, l]) => (
          <li key={k} className={cn("flex-1 rounded-xl px-3 py-2 text-center", step === k ? "bg-primary text-primary-fg font-semibold" : "bg-subtle text-fg-muted")}>
            {l}
          </li>
        ))}
      </ol>

      {step === "study" && (
        <div className="card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold flex items-center gap-2">
              <BookOpen className="h-4 w-4" /> חומר הלימוד {topicName && `· ${topicName}`}
            </h2>
            <Badge tone="accent">⏱ {Math.floor(studySec / 60)}:{String(studySec % 60).padStart(2, "0")}</Badge>
          </div>
          {materials.length > 0 && (
            <Select onChange={(e) => setSource((materials.find((m) => m.id === e.target.value)?.content ?? "").slice(0, 60000))} defaultValue={materials[0].id} aria-label="חומר מהספרייה">
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </Select>
          )}
          <Textarea value={source} maxLength={60000} aria-label="חומר הלימוד" onChange={(e) => setSource(e.target.value)} placeholder="הדביקו כאן את החומר שתלמדו (סיכום, פסקה מהספר…). אפשר גם להשאיר ריק וללמוד מהמחברת." className="min-h-64" dir="auto" />
          <p className="text-xs text-fg-muted">קראו והבינו את החומר. כשתרגישו מוכנים — החומר יוסתר ותכתבו כל מה שאתם זוכרים.</p>
          <Button
            onClick={() => {
              writeStarted.current = Date.now();
              setStep("write");
            }}
          >
            <EyeOff className="h-4 w-4" /> הסתרת החומר והתחלת כתיבה
          </Button>
        </div>
      )}

      {step === "write" && (
        <div className="card p-5 space-y-4">
          <h2 className="font-semibold">כתבו כל מה שאתם זוכרים — בלי להציץ</h2>
          <p className="text-xs text-fg-muted">רעיונות, מושגים, תאריכים, קשרים, דוגמאות. גם נקודות חלקיות זה בסדר.</p>
          <Textarea value={recall} maxLength={30000} onChange={(e) => setRecall(e.target.value)} className="min-h-72" autoFocus dir="auto" aria-label="מה שזכרתי" />
          <div className="flex gap-2">
            <Button onClick={submit} loading={loading} disabled={!recall.trim()}>
              <Sparkles className="h-4 w-4" /> השוואה למקור
            </Button>
            <Button variant="ghost" onClick={() => setStep("study")}>
              חזרה לחומר
            </Button>
          </div>
        </div>
      )}

      {step === "result" && result && (
        <div className="space-y-4">
          <div className="card p-5">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-semibold">כיסוי</h2>
              <span className="text-2xl font-bold">{result.score === null ? "—" : `${result.score}%`}</span>
            </div>
            <Progress value={result.score ?? 0} tone={(result.score ?? 0) >= 70 ? "success" : (result.score ?? 0) >= 40 ? "primary" : "warning"} label="כיסוי" />
            {result.aiFailed && <Alert tone="warning" title="השוואת ה-AI נכשלה — מוצגת השוואה לפי מונחי מפתח." className="mt-3" />}
          </div>
          {result.ai && (
            <div className="grid gap-4 md:grid-cols-3">
              <div className="card p-4">
                <h3 className="text-sm font-semibold flex items-center gap-1.5 text-success mb-2">
                  <CheckCircle2 className="h-4 w-4" /> נזכרת
                </h3>
                <ul className="text-sm space-y-1 list-disc ps-4">{result.ai.covered.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
              <div className="card p-4">
                <h3 className="text-sm font-semibold flex items-center gap-1.5 text-warning mb-2">
                  <XCircle className="h-4 w-4" /> נשכח
                </h3>
                <ul className="text-sm space-y-1 list-disc ps-4">{result.ai.missing.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
              <div className="card p-4">
                <h3 className="text-sm font-semibold flex items-center gap-1.5 text-danger mb-2">
                  <AlertTriangle className="h-4 w-4" /> טעויות
                </h3>
                {result.ai.errors.length ? <ul className="text-sm space-y-1 list-disc ps-4">{result.ai.errors.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="text-sm text-fg-muted">לא נמצאו טעויות.</p>}
              </div>
            </div>
          )}
          {result.ai?.feedback && (
            <div className="card p-4">
              <Markdown text={result.ai.feedback} />
            </div>
          )}
          {result.rule && (
            <div className="card p-4">
              <h3 className="text-sm font-semibold mb-2">מונחי מפתח מהמקור ({result.rule.hit.length}/{result.rule.total})</h3>
              <div className="flex flex-wrap gap-1.5">
                {result.rule.hit.map((t) => (
                  <Badge key={t} tone="success">
                    {t}
                  </Badge>
                ))}
                {result.rule.missed.map((t) => (
                  <Badge key={t} tone="warning">
                    {t}
                  </Badge>
                ))}
              </div>
              <p className="mt-2 text-xs text-fg-muted">ירוק = הופיע במה שכתבת, כתום = לא הופיע. זו השוואה מילולית — מושג שנכתב במילים אחרות עשוי להופיע ככתום.</p>
            </div>
          )}
          {!result.rule && !result.ai && <Alert tone="primary" title="נשמר">ללא חומר מקור ו-AI אין השוואה אוטומטית — השוו בעצמכם למחברת וסמנו מה חסר.</Alert>}
          {source && (
            <details className="card p-4">
              <summary className="cursor-pointer text-sm font-medium">הצגת חומר המקור להשוואה</summary>
              <Markdown text={source} className="mt-3" />
            </details>
          )}
          <Button
            variant="outline"
            onClick={() => {
              setRecall("");
              setResult(null);
              started.current = Date.now();
              setStudySec(0);
              setStep("study");
            }}
          >
            סבב נוסף
          </Button>
        </div>
      )}
    </div>
  );
}
