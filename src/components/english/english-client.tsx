"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, KeyRound, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Alert, Badge } from "@/components/ui/misc";
import { Spinner } from "@/components/ui/spinner";
import { deleteLesson, requestLesson, saveLessonResult } from "@/server/actions/lessons";
import { FilePicker, type PickedFile } from "@/components/ui/file-picker";
import { LevelCard, type LevelView } from "./level-card";

export type LessonCard = { id: string; title: string; desc: string; mine?: boolean; level?: string };
export type LessonStats = Record<string, { last: number; best: number; count: number }>;

const LEVEL_NAMES: Record<string, string> = { beginner: "מתחיל", intermediate: "בינוני", advanced: "מתקדם" };

/** Same bands as the deck's own summary ring. */
export function levelLabel(pct: number) {
  if (pct >= 90) return { text: "מצוין", tone: "success" as const };
  if (pct >= 75) return { text: "טוב מאוד", tone: "success" as const };
  if (pct >= 50) return { text: "בדרך הנכונה", tone: "warning" as const };
  return { text: "כדאי לחזור", tone: "danger" as const };
}

export function EnglishClient({ lessons, stats, currentId, theme, aiReady, level }: { lessons: LessonCard[]; stats: LessonStats; currentId: string; theme: string; aiReady: boolean; level: LevelView }) {
  const router = useRouter();
  const current = lessons.find((l) => l.id === currentId) ?? lessons[0];
  const saved = useRef<string>("");
  const [notice, setNotice] = useState<string | null>(null);

  // The deck reports the student's real answers; a finished lesson is saved as a result.
  useEffect(() => {
    const onMsg = async (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { type?: string; id?: string; ok?: number; total?: number; finished?: boolean; lesson?: string; slide?: string };
      // "לא הבנתי" in the deck: hand the slide to the AI tutor (stored locally, not in the URL).
      if (d?.type === "lumen-ask" && typeof d.slide === "string") {
        try {
          sessionStorage.setItem("lumen:ask", `לא הבנתי את השקף הזה בשיעור "${String(d.lesson ?? "").slice(0, 120)}":\n${d.slide.slice(0, 1500)}\n\nתסביר לי אותו בדרך אחרת, פשוט יותר, עם דוגמה משלך, ואז תבדוק אם הבנתי.`);
        } catch {}
        router.push("/tutor?ask=1");
        return;
      }
      if (d?.type !== "lumen-lesson" || !d.finished || !d.id || !d.total) return;
      const key = `${d.id}:${d.ok}/${d.total}`;
      if (saved.current === key) return;
      saved.current = key;
      const r = await saveLessonResult({ lessonId: d.id, ok: d.ok ?? 0, total: d.total });
      if (r.ok) {
        setNotice(`התוצאה נשמרה: ${r.data.pct}% · ${levelLabel(r.data.pct).text}`);
        router.refresh();
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [router]);

  const go = (id: string) => router.push(`/english?l=${encodeURIComponent(id)}`, { scroll: false });

  return (
    <div className="space-y-4">
      <LevelCard view={level} onStudy={go} />
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {lessons.map((x) => {
          const s = stats[x.id];
          const lab = s ? levelLabel(s.last) : null;
          const active = x.id === current.id;
          return (
            <button
              key={x.id}
              type="button"
              onClick={() => go(x.id)}
              className={`card p-3 text-start transition-colors ${active ? "border-primary bg-primary-soft ring-2 ring-primary" : "hover:bg-subtle"}`}
              aria-current={active ? "page" : undefined}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-sm font-semibold">{x.title}</div>
                {x.mine && <Badge tone="primary">AI{x.level ? ` · ${LEVEL_NAMES[x.level] ?? x.level}` : ""}</Badge>}
              </div>
              <div className="mt-0.5 line-clamp-2 text-xs text-fg-muted">{x.desc}</div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                {s && lab ? (
                  <>
                    <Badge tone={lab.tone}>{lab.text}</Badge>
                    <span className="text-fg-muted">
                      אחרון {s.last}% · שיא {s.best}% · {s.count === 1 ? "פעם אחת" : `${s.count} פעמים`}
                    </span>
                  </>
                ) : (
                  <span className="text-fg-muted">עוד לא תורגל</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {notice && (
        <Alert tone="success" className="flex items-center justify-between">
          {notice}
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-fg-muted">הרמה מתעדכנת כשמגיעים לשקופית הסיכום בסוף השיעור.</div>
        <div className="flex gap-2">
          <a className="btn-link inline-flex items-center gap-1 text-sm text-primary hover:underline" href={`/lessons/deck/${current.id}?download=1`}>
            <Download className="h-4 w-4" /> הורדת השיעור כקובץ
          </a>
          {current.mine && <DeleteButton id={current.id} onDone={() => go(lessons[0].id)} />}
        </div>
      </div>

      <iframe
        key={current.id}
        src={`/lessons/deck/${current.id}${theme}`}
        title={current.title}
        allow="fullscreen; autoplay"
        allowFullScreen
        className="card h-[calc(100dvh-9.5rem)] min-h-[440px] w-full scroll-mt-20 overflow-hidden p-0 lg:h-[calc(100dvh-14rem)] lg:min-h-[600px]"
      />

      <RequestLesson aiReady={aiReady} onCreated={go} known={level.level} />
    </div>
  );
}

function DeleteButton({ id, onDone }: { id: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 text-sm text-danger hover:underline disabled:opacity-50"
      disabled={busy}
      onClick={async () => {
        if (!confirm("למחוק את השיעור הזה?")) return;
        setBusy(true);
        const r = await deleteLesson({ id });
        setBusy(false);
        if (r.ok) onDone();
      }}
    >
      <Trash2 className="h-4 w-4" /> מחיקה
    </button>
  );
}

function RequestLesson({ aiReady, onCreated, known }: { aiReady: boolean; onCreated: (id: string) => void; known: string | null }) {
  const [topic, setTopic] = useState("");
  // /english?topic=… (e.g. "make a deck from this chat" in the tutor) fills the request form.
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("topic");
    if (t) {
      setTopic(t.slice(0, 300));
      document.getElementById("req-topic")?.scrollIntoView({ block: "center" });
    }
  }, []);
  const [level, setLevel] = useState<"auto" | "beginner" | "intermediate" | "advanced">("auto");
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldError(undefined);
    if (topic.trim().length < 2 && !files.length) return setFieldError("כתבו על מה השיעור, או צרפו קובץ או תמונה");
    setBusy(true);
    const r = await requestLesson({ topic, level, files });
    setBusy(false);
    if (!r.ok) {
      setFieldError(r.fieldErrors?.topic?.[0]);
      return setError(r.error);
    }
    setTopic("");
    setFiles([]);
    onCreated(r.data.id);
  };

  return (
    <section className="card p-4" aria-labelledby="req-title">
      <h2 id="req-title" className="flex items-center gap-2 text-base font-semibold">
        <Sparkles className="h-4 w-4 text-primary" /> בקשת קובץ לימוד
      </h2>
      <p className="mt-1 text-sm text-fg-muted">
        כתבו נושא, או צלמו דף עבודה או עמוד מהספר וצרפו אותו. ה-AI יכין שיעור מלא ברמה שלכם: הסבר צעד אחר צעד, טיפים, טעויות נפוצות ותרגילים. הוא יופיע למעלה, ואפשר להוריד אותו כקובץ.
      </p>
      {!aiReady && (
        <Alert tone="warning" className="mt-3">
          <span className="inline-flex items-center gap-1">
            <KeyRound className="h-4 w-4" /> צריך מפתח AI כדי לבקש קובץ לימוד.{" "}
            <a href="/ai-keys" className="font-medium underline">
              לעמוד מפתחות AI
            </a>
          </span>
        </Alert>
      )}
      <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-[1fr_13rem_auto] sm:items-end">
        <Field label="נושא" htmlFor="req-topic" error={fieldError}>
          <Input id="req-topic" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="למשל: Present Perfect, a/an/the, Passive voice" maxLength={300} />
        </Field>
        <Field label="רמה" htmlFor="req-level">
          <Select id="req-level" value={level} onChange={(e) => setLevel(e.target.value as typeof level)}>
            <option value="auto">{known ? `לפי הרמה שלי (${LEVEL_NAMES[known]})` : "אוטומטי"}</option>
            <option value="beginner">מתחיל</option>
            <option value="intermediate">בינוני</option>
            <option value="advanced">מתקדם</option>
          </Select>
        </Field>
        <div className="sm:col-span-3">
          <FilePicker files={files} onChange={setFiles} max={3} />
        </div>
        <Button type="submit" disabled={busy || !aiReady} className="sm:col-start-3 sm:row-start-1">
          {busy ? <Spinner /> : <Sparkles className="h-4 w-4" />} {busy ? "מכין שיעור…" : "הכנת שיעור"}
        </Button>
      </form>
      {error && (
        <Alert tone="danger" className="mt-3">
          {error}
        </Alert>
      )}
    </section>
  );
}
