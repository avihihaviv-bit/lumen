"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Headphones, MessageCircleQuestion, Pause, Play, RefreshCw, ScrollText, Send, SkipBack, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { Alert } from "@/components/ui/misc";
import { Tabs } from "@/components/ui/tabs";
import { Markdown } from "@/components/markdown";
import { askMaterial, podcastFromMaterial } from "@/server/actions/capture";
import type { MaterialData } from "@/db/schema";

type Podcast = NonNullable<MaterialData["podcast"]>;
type Tab = "podcast" | "ask" | "transcript";

/** Study tools under a library item: a two-host audio review, questions about this item, and the lecture transcript. */
export function MaterialStudy({ id, podcast, transcript, aiReady }: { id: string; podcast?: Podcast; transcript?: string; aiReady: boolean }) {
  const [tab, setTab] = useState<Tab>("podcast");
  const items: { value: Tab; label: React.ReactNode }[] = [
    { value: "podcast", label: <span className="inline-flex items-center gap-1.5"><Headphones className="h-4 w-4" /> פודקאסט</span> },
    { value: "ask", label: <span className="inline-flex items-center gap-1.5"><MessageCircleQuestion className="h-4 w-4" /> שאלות על החומר</span> },
  ];
  if (transcript) items.push({ value: "transcript", label: <span className="inline-flex items-center gap-1.5"><ScrollText className="h-4 w-4" /> תמלול מקורי</span> });
  return (
    <section className="card mt-4 p-5" aria-label="כלי לימוד">
      <Tabs value={tab} onChange={setTab} items={items} />
      <div className="mt-4">
        {tab === "podcast" && <PodcastPanel id={id} initial={podcast} aiReady={aiReady} />}
        {tab === "ask" && <AskPanel id={id} aiReady={aiReady} />}
        {tab === "transcript" && transcript && <p className="whitespace-pre-wrap text-sm leading-7 text-fg-muted" dir="auto">{transcript}</p>}
      </div>
    </section>
  );
}

const NoKey = ({ what }: { what: string }) => (
  <Alert tone="warning">
    כדי {what} צריך מפתח AI.{" "}
    <a href="/ai-keys" className="font-medium underline">לעמוד מפתחות AI</a>
  </Alert>
);

function pickVoices() {
  const all = typeof speechSynthesis === "undefined" ? [] : speechSynthesis.getVoices();
  const he = all.filter((v) => v.lang.toLowerCase().startsWith("he") || v.lang.toLowerCase().startsWith("iw"));
  return { a: he[0] ?? null, b: he[1] ?? he[0] ?? null, has: he.length > 0, any: all.length > 0 };
}

function PodcastPanel({ id, initial, aiReady }: { id: string; initial?: Podcast; aiReady: boolean }) {
  const [pod, setPod] = useState<Podcast | undefined>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pos, setPos] = useState<{ c: number; l: number }>({ c: 0, l: 0 });
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [voices, setVoices] = useState(() => ({ a: null as SpeechSynthesisVoice | null, b: null as SpeechSynthesisVoice | null, has: true, any: true }));
  // Known only in the browser: the server's page has to be the same as the first one here.
  const [supported, setSupported] = useState(true);
  useEffect(() => setSupported("speechSynthesis" in window), []);
  const playingRef = useRef(false);
  /** Only the line that is being read now may go on to the next one: stopping a line also reports that it ended. */
  const turn = useRef(0);

  useEffect(() => {
    if (!supported || !("speechSynthesis" in window)) return;
    const load = () => setVoices(pickVoices());
    load();
    speechSynthesis.addEventListener("voiceschanged", load);
    return () => {
      speechSynthesis.removeEventListener("voiceschanged", load);
      speechSynthesis.cancel();
    };
  }, [supported]);

  const flat = pod ? pod.chapters.flatMap((c, ci) => c.lines.map((l, li) => ({ ...l, ci, li }))) : [];
  const index = flat.findIndex((x) => x.ci === pos.c && x.li === pos.l);

  const speakFrom = useCallback(
    (i: number) => {
      if (!supported || !pod) return;
      const mine = ++turn.current;
      speechSynthesis.cancel();
      const line = flat[i];
      if (!line) {
        playingRef.current = false;
        setPlaying(false);
        return;
      }
      setPos({ c: line.ci, l: line.li });
      const u = new SpeechSynthesisUtterance(line.text);
      const v = line.host === "A" ? voices.a : voices.b;
      if (v) u.voice = v;
      u.lang = v?.lang ?? "he-IL";
      u.rate = rate;
      // With a single Hebrew voice the two hosts still sound different.
      u.pitch = line.host === "B" && voices.a === voices.b ? 1.35 : 1;
      u.onend = () => {
        if (playingRef.current && mine === turn.current) speakFrom(i + 1);
      };
      u.onerror = () => {
        if (mine !== turn.current || !playingRef.current) return;
        playingRef.current = false;
        setPlaying(false);
        setError("ההקראה נעצרה. לחצו שוב על ניגון.");
      };
      speechSynthesis.speak(u);
    },
    [supported, pod, flat, voices, rate],
  );

  const toggle = () => {
    if (playing) {
      playingRef.current = false;
      setPlaying(false);
      speechSynthesis.cancel();
    } else {
      playingRef.current = true;
      setPlaying(true);
      setError(null);
      // After the end, play starts from the beginning.
      speakFrom(index >= flat.length - 1 ? 0 : Math.max(0, index));
    }
  };
  const jump = (i: number) => {
    if (playing) speakFrom(i);
    else if (flat[i]) setPos({ c: flat[i].ci, l: flat[i].li });
  };

  // A new speed is heard at once, from the start of the current line.
  const [restart, setRestart] = useState(0);
  const again = useRef(() => {});
  useEffect(() => void (again.current = () => playingRef.current && speakFrom(Math.max(0, index))));
  useEffect(() => {
    if (restart) again.current();
  }, [restart]);

  const generate = async (regenerate = false) => {
    setBusy(true);
    setError(null);
    const r = await podcastFromMaterial({ id, regenerate });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    turn.current++;
    if (supported) speechSynthesis.cancel();
    playingRef.current = false;
    setPlaying(false);
    setPod(r.data);
    setPos({ c: 0, l: 0 });
  };

  if (!pod)
    return (
      <div className="space-y-3">
        <p className="text-sm text-fg-muted">שיחה קצרה בין מורה לתלמיד שעוברת על החומר הזה, עם פרקים ותמלול. טוב לחזרה באוזניות.</p>
        {!aiReady ? <NoKey what="ליצור פודקאסט" /> : <Button onClick={() => generate()} loading={busy}><Headphones className="h-4 w-4" /> יצירת פודקאסט</Button>}
        {error && <Alert tone="danger">{error}</Alert>}
      </div>
    );

  const total = flat.length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold" dir="auto">{pod.title}</h3>
        {aiReady && (
          <button type="button" onClick={() => generate(true)} disabled={busy} className="inline-flex items-center gap-1 text-xs text-fg-muted hover:text-fg disabled:opacity-50">
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} /> פודקאסט חדש
          </button>
        )}
      </div>
      {!supported ? (
        <Alert tone="warning">הדפדפן הזה לא יודע להקריא. אפשר לקרוא את התמלול למטה.</Alert>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-gradient-to-l from-violet-600 to-indigo-600 p-3 text-white">
          <button type="button" aria-label="אחורה" onClick={() => jump(Math.max(0, index - 1))} className="rounded-full p-2 hover:bg-white/15"><SkipForward className="h-5 w-5" /></button>
          <button type="button" aria-label={playing ? "השהיה" : "ניגון"} onClick={toggle} className="grid h-12 w-12 place-items-center rounded-full bg-white text-indigo-700 shadow">
            {playing ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6" />}
          </button>
          <button type="button" aria-label="קדימה" onClick={() => jump(Math.min(total - 1, index + 1))} className="rounded-full p-2 hover:bg-white/15"><SkipBack className="h-5 w-5" /></button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{pod.chapters[pos.c]?.title}</div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/25"><div className="h-full bg-white transition-all" style={{ width: `${((index + 1) / total) * 100}%` }} /></div>
          </div>
          <label className="flex items-center gap-1 text-xs">
            מהירות
            <select value={rate} onChange={(e) => (setRate(Number(e.target.value)), setRestart((n) => n + 1))} className="rounded-md bg-white/15 px-1 py-0.5 text-white">
              {[0.8, 1, 1.2, 1.5].map((r) => <option key={r} value={r} className="text-black">{r}×</option>)}
            </select>
          </label>
        </div>
      )}
      {supported && voices.any && !voices.has && <p className="text-xs text-fg-muted">לא נמצא קול עברי במכשיר, אז ההקראה עלולה להישמע לא טוב. אפשר להוסיף קול עברי בהגדרות המערכת.</p>}
      <ol className="space-y-4">
        {pod.chapters.map((c, ci) => (
          <li key={ci}>
            <button type="button" onClick={() => jump(flat.findIndex((x) => x.ci === ci))} className="mb-1.5 text-sm font-semibold text-primary hover:underline">
              {ci + 1}. {c.title}
            </button>
            <div className="space-y-1.5">
              {c.lines.map((l, li) => {
                const cur = ci === pos.c && li === pos.l;
                return (
                  <p key={li} dir="auto" onClick={() => jump(flat.findIndex((x) => x.ci === ci && x.li === li))} className={`cursor-pointer rounded-lg px-2 py-1 text-sm leading-6 transition-colors ${cur ? "bg-primary-soft ring-1 ring-primary" : "hover:bg-subtle"}`}>
                    <span className={`me-1.5 font-semibold ${l.host === "A" ? "text-violet-600 dark:text-violet-400" : "text-teal-600 dark:text-teal-400"}`}>{l.host === "A" ? "מורה:" : "תלמיד:"}</span>
                    {l.text}
                  </p>
                );
              })}
            </div>
          </li>
        ))}
      </ol>
      {error && <Alert tone="danger">{error}</Alert>}
    </div>
  );
}

function AskPanel({ id, aiReady }: { id: string; aiReady: boolean }) {
  const [msgs, setMsgs] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!aiReady) return <NoKey what="לשאול שאלות על החומר" />;
  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const question = q.trim();
    if (question.length < 2 || busy) return;
    setBusy(true);
    setError(null);
    const r = await askMaterial({ id, question, history: msgs.slice(-10) });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setMsgs((m) => [...m, { role: "user", content: question }, { role: "assistant", content: r.data.answer }]);
    setQ("");
  };
  return (
    <div className="space-y-3">
      {msgs.length === 0 && <p className="text-sm text-fg-muted">שאלו כל דבר על החומר הזה. התשובות מבוססות עליו, ואם משהו לא מופיע בו, זה ייאמר.</p>}
      <div className="space-y-2">
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "ms-auto max-w-[85%] rounded-2xl bg-primary px-3 py-2 text-sm text-white" : "max-w-[95%] rounded-2xl bg-subtle px-3 py-2"} dir="auto">
            {m.role === "user" ? m.content : <Markdown text={m.content} />}
          </div>
        ))}
      </div>
      <form onSubmit={send} className="flex items-end gap-2">
        <Textarea value={q} onChange={(e) => setQ(e.target.value)} rows={2} placeholder="למשל: תסביר לי שוב את החלק השני בפשטות" aria-label="שאלה" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) send(e); }} />
        <Button type="submit" loading={busy} aria-label="שליחה"><Send className="h-4 w-4" /></Button>
      </form>
      {error && <Alert tone="danger">{error}</Alert>}
    </div>
  );
}
