"use client";
import { recognitionCtor, type Rec } from "@/lib/speech";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FileUp, Link2, Mic, Square, Sparkles, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { SCHOOL_SUBJECTS, lessonLang, sameSubject, schoolSubject } from "@/lib/school-subjects";
import { Alert } from "@/components/ui/misc";
import { Tabs } from "@/components/ui/tabs";
import { notesFromSource } from "@/server/actions/capture";
import { youtubeId } from "@/lib/youtube";

type Kind = "lecture" | "youtube" | "text";

const DRAFT = "lumen:capture-draft";
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function CaptureClient({ subjects, aiReady }: { subjects: { id: string; name: string }[]; aiReady: boolean }) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>("lecture");
  const [text, setText] = useState("");
  const [interim, setInterim] = useState("");
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  /** "id:<uuid>" for one of the student's subjects, "new:<name>" for a school subject they don't have yet. */
  const [subject, setSubject] = useState("");
  const subjectOptions = [
    ...subjects.map((s) => ({ key: `id:${s.id}`, name: s.name, emoji: schoolSubject(s.name)?.emoji ?? "📘" })),
    ...SCHOOL_SUBJECTS.filter((p) => !subjects.some((s) => sameSubject(s.name, p.name))).map((p) => ({ key: `new:${p.name}`, name: p.name, emoji: p.emoji })),
  ];
  const pickSubject = (key: string) => {
    const next = subject === key ? "" : key;
    setSubject(next);
    if (next && !recording) setLang(lessonLang(subjectOptions.find((o) => o.key === next)!.name));
  };
  const [lang, setLang] = useState("he-IL");
  const [recording, setRecording] = useState(false);
  const [secs, setSecs] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);
  const rec = useRef<Rec | null>(null);
  const want = useRef(false);
  const pendingText = useRef("");
  const touched = useRef(false);
  const [restored, setRestored] = useState(false);

  useEffect(() => setSupported(!!recognitionCtor()), []);
  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);
  useEffect(() => () => {
    want.current = false;
    rec.current?.stop();
  }, []);

  // A whole lesson can be in here: it is kept on this device until the summary is ready.
  const loaded = useRef(false);
  useEffect(() => {
    try {
      const old = localStorage.getItem(DRAFT);
      if (old) {
        setText((t) => t || old);
        setRestored(true);
      }
    } catch {}
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      if (text.trim()) localStorage.setItem(DRAFT, text);
      else if (touched.current) localStorage.removeItem(DRAFT);
    } catch {}
    if (text.trim()) touched.current = true;
  }, [text]);

  const start = () => {
    const C = recognitionCtor();
    if (!C) return;
    setError(null);
    const r = new C();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let live = "";
      let done = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) done += res[0].transcript.trim() + " ";
        else live += res[0].transcript;
      }
      if (done) setText((t) => (t ? `${t.trimEnd()} ${done}` : done));
      setInterim(live);
      pendingText.current = live;
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        want.current = false;
        setError("אין הרשאה למיקרופון. אשרו גישה למיקרופון בדפדפן ונסו שוב.");
      } else if (e.error === "audio-capture" || e.error === "network" || e.error === "language-not-supported") {
        want.current = false;
        setError({ "audio-capture": "לא נמצא מיקרופון.", network: "זיהוי הדיבור צריך חיבור לאינטרנט. מה שכבר תומלל נשמר כאן.", "language-not-supported": "הדפדפן לא תומך בתמלול בשפה הזו." }[e.error]);
      }
    };
    // Browsers stop listening after a pause; keep going until the student presses stop.
    r.onend = () => {
      // Words the browser didn't finalize before it stopped are kept, not lost.
      const rest = pendingText.current.trim();
      pendingText.current = "";
      if (rest) setText((t) => (t ? `${t.trimEnd()} ${rest} ` : `${rest} `));
      setInterim("");
      if (want.current) {
        try {
          r.start();
        } catch {
          /* already started */
        }
      } else setRecording(false);
    };
    rec.current = r;
    want.current = true;
    if (!text.trim()) setSecs(0);
    try {
      r.start();
      setRecording(true);
    } catch {
      want.current = false;
      setError("ההקלטה לא התחילה. נסו שוב.");
    }
  };
  const stop = () => {
    want.current = false;
    rec.current?.stop();
    setRecording(false);
  };

  const submit = async () => {
    setError(null);
    if (kind === "youtube" && !youtubeId(url)) return setError("הדביקו קישור לסרטון YouTube");
    if (recording) stop();
    setBusy(true);
    const r = await notesFromSource({ kind, text: kind === "youtube" ? "" : `${text.trimEnd()} ${interim}`.trim(), url, title, subjectId: subject.startsWith("id:") ? subject.slice(3) : null, subjectName: subject.startsWith("new:") ? subject.slice(4) : undefined });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    if (kind !== "youtube") try {
      localStorage.removeItem(DRAFT);
    } catch {}
    router.push(`/library/${r.data.id}`);
  };

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return (
    <div className="space-y-4">
      <Tabs
        value={kind}
        onChange={(k) => {
          if (recording) stop();
          setKind(k);
          setError(null);
        }}
        items={[
          { value: "lecture", label: <span className="inline-flex items-center gap-1.5"><Mic className="h-4 w-4" /> הקלטת שיעור</span> },
          { value: "youtube", label: <span className="inline-flex items-center gap-1.5"><Link2 className="h-4 w-4" /> סרטון YouTube</span> },
          { value: "text", label: <span className="inline-flex items-center gap-1.5"><Type className="h-4 w-4" /> טקסט</span> },
        ]}
      />

      <div className="card space-y-4 p-5">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">באיזה מקצוע?</legend>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="מקצוע">
            {subjectOptions.map((o) => (
              <button
                key={o.key}
                type="button"
                aria-pressed={subject === o.key}
                onClick={() => pickSubject(o.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-sm transition sm:py-1.5",
                  subject === o.key ? "border-primary bg-primary text-primary-fg shadow-sm" : "border-border hover:bg-subtle",
                )}
              >
                <span aria-hidden>{o.emoji}</span> {o.name}
              </button>
            ))}
          </div>
        </fieldset>
        {kind === "lecture" &&
          (!supported ? (
            <Alert tone="warning">הדפדפן הזה לא תומך בתמלול חי. ב-Chrome או Edge זה עובד. אפשר גם להדביק תמלול בלשונית טקסט.</Alert>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                {recording ? (
                  <Button variant="danger" onClick={stop}><Square className="h-4 w-4" /> עצירה</Button>
                ) : (
                  <Button onClick={start}><Mic className="h-4 w-4" /> {text ? "להמשיך להקליט" : "התחלת הקלטה"}</Button>
                )}
                <div className="w-36">
                  <Select value={lang} onChange={(e) => setLang(e.target.value)} disabled={recording} aria-label="שפת השיעור">
                    <option value="he-IL">🗣️ עברית</option>
                    <option value="en-US">🗣️ English</option>
                    <option value="ar-IL">🗣️ العربية</option>
                  </Select>
                </div>
                {recording && (
                  <span className="inline-flex items-center gap-2 text-sm font-medium text-danger" aria-live="polite">
                    <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-danger" /> מקליט · <span dir="ltr">{fmt(secs)}</span>
                  </span>
                )}
                {words > 0 && <span className="text-xs text-fg-muted">{words} מילים</span>}
              </div>
              <p className="text-xs text-fg-muted">
                התמלול נעשה בדפדפן, ולא נשמרת הקלטת קול. ב-Chrome הדיבור נשלח לשירות זיהוי הדיבור של Google לצורך התמלול. אפשר לתקן את הטקסט לפני הסיכום.
              </p>
              <Textarea value={text + (interim ? ` ${interim}` : "")} onChange={(e) => setText(e.target.value)} readOnly={recording} rows={9} placeholder="כאן יופיע מה שנאמר בשיעור…" aria-label="תמלול" dir="auto" />
            </>
          ))}

        {kind === "youtube" && (
          <>
            <Field label="קישור לסרטון" htmlFor="yt" hint="סרטון ציבורי. הסיכום נעשה עם Gemini, ולכן צריך מפתח Gemini.">
              <Input id="yt" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" dir="ltr" inputMode="url" />
            </Field>
            {youtubeId(url) && (
              <div className="aspect-video overflow-hidden rounded-xl">
                <iframe src={`https://www.youtube-nocookie.com/embed/${youtubeId(url)}`} title="תצוגה מקדימה" className="h-full w-full" allow="encrypted-media; picture-in-picture" allowFullScreen loading="lazy" />
              </div>
            )}
          </>
        )}

        {kind === "text" && (
          <Field label="החומר" htmlFor="txt" hint="מדביקים סיכום, פרק מהספר או תמלול. ל-PDF ותמונות יש ייבוא בספרייה.">
            <Textarea id="txt" value={text} onChange={(e) => setText(e.target.value)} rows={10} dir="auto" />
          </Field>
        )}

        <Field label="כותרת (לא חובה)" htmlFor="ttl">
          <Input id="ttl" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="ה-AI יציע כותרת" />
        </Field>

        {restored && kind !== "youtube" && text.trim() && (
          <p className="text-xs text-fg-muted">
            הטקסט מהפעם הקודמת שוחזר.{" "}
            <button type="button" className="font-medium text-primary underline" onClick={() => (setText(""), setRestored(false))}>
              להתחיל מחדש
            </button>
          </p>
        )}
        {!aiReady && (
          <Alert tone="warning">
            כדי להפוך את זה לסיכום צריך מפתח AI. <a href="/ai-keys" className="font-medium underline">לעמוד מפתחות AI</a>
          </Alert>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={submit} loading={busy} disabled={!aiReady || (kind !== "youtube" && words < 15)}>
            <Sparkles className="h-4 w-4" /> {busy ? "מכין סיכום…" : "יצירת סיכום"}
          </Button>
          {kind !== "youtube" && words > 0 && words < 15 && <span className="text-xs text-fg-muted">צריך לפחות 15 מילים כדי לסכם</span>}
          <Link href="/library" className="inline-flex items-center gap-1 text-sm text-primary hover:underline"><FileUp className="h-4 w-4" /> ייבוא PDF או תמונה בספרייה</Link>
        </div>
        {error && <Alert tone="danger">{error}</Alert>}
      </div>

      <div className="card p-5 text-sm text-fg-muted">
        <div className="mb-1 font-semibold text-fg">אחרי הסיכום, בעמוד שלו:</div>
        פודקאסט של מורה ותלמיד עם פרקים ותמלול · שאלות על החומר · כרטיסיות לחזרה מרווחת · בוחן מהחומר
      </div>
    </div>
  );
}
