"use client";
import { Thinking } from "@/components/ui/thinking";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Bot, Check, Copy, Mic, Paperclip, RotateCcw, Square, User, Volume2, VolumeX, X } from "lucide-react";
import { canSpeak, recognitionCtor, speakMixed, stopSpeaking, type Rec } from "@/lib/speech";
import { Markdown } from "@/components/markdown";
import { FilePicker, type PickedFile } from "@/components/ui/file-picker";
import { Alert } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

export type ChatMessage = { id: string; role: "user" | "assistant"; content: string; attachments?: string[]; error?: boolean; files?: PickedFile[] };
let serial = 0;

export function useChatStream({ kind, mode, topicId, conversationId, onConversation }: { kind: "tutor" | "coach" | "feynman"; mode?: string; topicId?: string | null; conversationId: string | null; onConversation?: (id: string) => void }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const convRef = useRef<string | null>(conversationId);
  useEffect(() => {
    convRef.current = conversationId;
  }, [conversationId]);

  const send = useCallback(
    async (text: string, files: PickedFile[] = []) => {
      if (!text.trim() || streaming) return false;
      setError(null);
      const n = ++serial;
      const userMsg: ChatMessage = { id: `u${n}`, role: "user", content: text, attachments: files.map((f) => f.name), files };
      const asstId = `a${n}`;
      // Nothing was answered: both bubbles go, and the text goes back to the box.
      const undo = () => setMessages((m) => m.filter((x) => x.id !== asstId && x.id !== userMsg.id));
      let acc = "";
      setMessages((m) => [...m, userMsg, { id: asstId, role: "assistant", content: "" }]);
      setStreaming(true);
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ conversationId: convRef.current, kind, mode, topicId: topicId || null, message: text, files }),
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) {
          const j = (await res.json().catch(() => ({}))) as { error?: string };
          undo();
          setError(j.error ?? (res.status === 413 ? "הקבצים גדולים מדי לשליחה אחת." : "השרת לא ענה. נסו שוב."));
          return false;
        }
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        let headerParsed = false;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          if (!headerParsed) {
            const nl = buf.indexOf("\n");
            if (nl === -1) continue;
            try {
              const h = JSON.parse(buf.slice(0, nl));
              if (h.conversationId && h.conversationId !== convRef.current) {
                convRef.current = h.conversationId;
                onConversation?.(h.conversationId);
              }
            } catch {}
            buf = buf.slice(nl + 1);
            headerParsed = true;
          }
          acc += buf;
          buf = "";
          const errIdx = acc.indexOf("[[ERROR]]");
          const visible = errIdx >= 0 ? acc.slice(0, errIdx) : acc;
          setMessages((m) => m.map((x) => (x.id === asstId ? { ...x, content: visible } : x)));
          if (errIdx >= 0) {
            setError(acc.slice(errIdx + 9).trim());
            if (!visible.trim()) {
              undo();
              return false;
            }
            setMessages((m) => m.map((x) => (x.id === asstId ? { ...x, error: true } : x)));
          }
        }
        return true;
      } catch (e) {
        const stopped = ctrl.signal.aborted;
        if (!stopped) setError("החיבור נקטע. נסו שוב.");
        if (!acc.trim()) {
          undo();
          return false;
        }
        // The part that arrived stays on the screen.
        if (!stopped) setMessages((m) => m.map((x) => (x.id === asstId ? { ...x, error: true } : x)));
        return true;
      } finally {
        if (abortRef.current === ctrl) {
          setStreaming(false);
          abortRef.current = null;
        }
      }
    },
    [kind, mode, topicId, streaming, onConversation],
  );

  const stop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };
  // Leaving the page ends the answer too.
  useEffect(() => () => abortRef.current?.abort(), []);
  /** For buttons that send a ready text: if it fails, the text waits in the composer. */
  const [back, setBack] = useState<{ text: string; files: PickedFile[] } | null>(null);
  const ask = async (text: string, files: PickedFile[] = []) => {
    const ok = await send(text, files);
    if (!ok) setBack({ text, files });
    return ok;
  };
  return { messages, setMessages, send, ask, back, streaming, stop, error, setError };
}

/** The element that scrolls the chat: the nearest scrollable parent, or the page. */
function scrollParent(el: HTMLElement | null): HTMLElement {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o === "auto" || o === "scroll") return p;
  }
  return document.scrollingElement as HTMLElement;
}

export function ChatMessages({ messages, streaming, empty, assistantName = "Lumen", onRetry }: { messages: ChatMessage[]; streaming: boolean; empty?: React.ReactNode; assistantName?: string; onRetry?: () => void }) {
  const endRef = useRef<HTMLDivElement>(null);
  const count = useRef(0);
  const lastAuto = useRef(0);
  const paused = useRef(false);
  // Follow the answer while it streams. If the student scrolls up from where we left them
  // (to re-read), stop following until they come back to the bottom. A new message always scrolls down.
  useEffect(() => {
    const added = messages.length > count.current;
    count.current = messages.length;
    const sc = scrollParent(endRef.current);
    const dist = sc.scrollHeight - sc.scrollTop - sc.clientHeight;
    if (sc.scrollTop < lastAuto.current - 8) paused.current = true;
    if (added || dist < 60) paused.current = false;
    if (paused.current) return;
    endRef.current?.scrollIntoView({ block: "end" });
    lastAuto.current = sc.scrollTop;
  }, [messages]);
  if (!messages.length) return <>{empty}</>;
  return (
    <div className="space-y-5 pb-2" aria-live="polite" aria-busy={streaming}>
      {messages.map((m, i) => {
        const last = i === messages.length - 1;
        return (
          <div key={m.id} className={cn("animate-in flex gap-2.5", m.role === "user" && "flex-row-reverse")}>
            <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full shadow-sm", m.role === "user" ? "bg-subtle text-fg-muted" : "hero-gradient text-white")} aria-hidden>
              {m.role === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
            </span>
            <div className={cn("min-w-0", m.role === "user" ? "max-w-[85%]" : "max-w-[92%] flex-1 sm:max-w-[85%] sm:flex-none")}>
              {m.role === "assistant" && <p className="mb-1 text-xs font-semibold text-fg-muted" aria-hidden>{assistantName}</p>}
              <div className={cn("rounded-2xl px-4 py-3", m.role === "user" ? "rounded-se-md bg-primary text-primary-fg shadow-sm" : cn("rounded-ss-md border bg-elevated shadow-[var(--shadow-sm)]", m.error ? "border-danger/40" : "border-border"))}>
                <span className="sr-only">{m.role === "user" ? "אני:" : `${assistantName}:`}</span>
                {m.role === "user" ? (
                  <p className="whitespace-pre-wrap text-[15px] leading-relaxed" dir="auto">
                    {m.content}
                  </p>
                ) : m.content ? (
                  <>
                    <Markdown text={m.content} />
                    {streaming && last && <span className="ms-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse rounded-sm bg-primary/60" aria-hidden />}
                    {!(streaming && last) && !m.error && <MessageActions text={m.content} />}
                  </>
                ) : streaming && last ? (
                  <Thinking />
                ) : null}
                {m.error && last && onRetry && !streaming && (
                  <button type="button" onClick={onRetry} className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-danger-soft px-3 py-1.5 text-xs font-semibold text-danger hover:brightness-95">
                    <RotateCcw className="h-3.5 w-3.5" /> התשובה נקטעה. לנסות שוב
                  </button>
                )}
                {m.attachments && m.attachments.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {m.attachments.map((a, k) => (
                      <span key={k} className="flex items-center gap-1 rounded-md bg-black/10 px-1.5 py-0.5 text-[11px]">
                        <Paperclip className="h-3 w-3" />
                        {a}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
      <div ref={endRef} />
    </div>
  );
}

/** Copy and read-aloud (Hebrew and English parts each in their own voice) under an answer. */
function MessageActions({ text }: { text: string }) {
  const [speaking, setSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [speech, setSpeech] = useState(false);
  const toast = useToast();
  const speakingRef = useRef(false);
  useEffect(() => void (speakingRef.current = speaking), [speaking]);
  useEffect(() => {
    setSpeech(canSpeak());
    return () => {
      // Only the answer being read is stopped when it leaves the screen.
      if (speakingRef.current) stopSpeaking();
    };
  }, []);
  const btn = "inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs text-fg-muted hover:bg-subtle hover:text-fg";
  return (
    <div className="mt-2 -mb-1 flex gap-1 border-t border-border/60 pt-1.5">
      {speech && (
        <button
          type="button"
          className={btn}
          onClick={() => {
            if (speaking) {
              stopSpeaking();
              setSpeaking(false);
              return;
            }
            speakMixed(text, () => setSpeaking(false));
            setSpeaking(true);
          }}
          aria-pressed={speaking}
        >
          {speaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />} {speaking ? "עצירה" : "הקראה"}
        </button>
      )}
      <button
        type="button"
        className={btn}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            toast({ tone: "error", title: "הדפדפן חסם את ההעתקה. סמנו את הטקסט והעתיקו ידנית." });
          }
        }}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "הועתק" : "העתקה"}
      </button>
    </div>
  );
}

const MIC_ERRORS: Record<string, string> = {
  "not-allowed": "אין הרשאה למיקרופון. אפשרו אותו בהגדרות הדפדפן לאתר הזה.",
  "service-not-allowed": "הדפדפן לא מרשה כאן זיהוי דיבור.",
  "audio-capture": "לא נמצא מיקרופון.",
  network: "זיהוי הדיבור צריך חיבור לאינטרנט.",
  "no-speech": "לא שמעתי כלום. נסו שוב.",
};

/** Dictation button: speech → text in the composer (browser speech recognition, where supported). */
function MicButton({ lang, onText }: { lang: string; onText: (t: string) => void }) {
  const [on, setOn] = useState(false);
  const [ok, setOk] = useState(false);
  const rec = useRef<Rec | null>(null);
  const toast = useToast();
  useEffect(() => {
    setOk(!!recognitionCtor());
    return () => rec.current?.stop();
  }, []);
  if (!ok) return null;
  const toggle = () => {
    if (on) {
      rec.current?.stop();
      return;
    }
    const C = recognitionCtor();
    if (!C) return;
    const r = new C();
    r.lang = lang;
    r.continuous = false;
    r.interimResults = false;
    r.onresult = (e) => {
      let t = "";
      for (let k = e.resultIndex; k < e.results.length; k++) if (e.results[k].isFinal) t += e.results[k][0].transcript;
      if (t.trim()) onText(t.trim());
    };
    r.onend = () => setOn(false);
    r.onerror = (e) => {
      setOn(false);
      const why = MIC_ERRORS[e.error];
      if (why) toast({ tone: "error", title: why });
    };
    rec.current = r;
    try {
      r.start();
      setOn(true);
    } catch {
      setOn(false);
    }
  };
  return (
    <button
      type="button"
      onClick={toggle}
      className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", on ? "bg-danger text-white animate-pulse" : "text-fg-muted hover:bg-subtle hover:text-fg")}
      aria-label={on ? "עצירת הקלטה" : lang.startsWith("en") ? "הקלטה באנגלית" : "הקלטה בקול"}
      aria-pressed={on}
      title={lang.startsWith("en") ? "דברו באנגלית" : "דברו במקום להקליד"}
    >
      <Mic className="h-[18px] w-[18px]" />
    </button>
  );
}

export function ChatComposer({ onSend, streaming, onStop, placeholder, allowFiles = true, initial = "", speechLang = "he-IL", back }: { back?: { text: string; files: PickedFile[] } | null; onSend: (text: string, files: PickedFile[]) => Promise<boolean>; streaming: boolean; onStop: () => void; placeholder?: string; allowFiles?: boolean; initial?: string; speechLang?: string }) {
  const [text, setText] = useState(initial);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(220, el.scrollHeight) + "px";
  }, [text]);
  // A question sent from a button that didn't go through waits here, so it isn't lost.
  const [seen, setSeen] = useState(back);
  if (back && back !== seen) {
    setSeen(back);
    if (!text.trim()) setText(back.text);
    if (!files.length) setFiles(back.files);
  }
  const submit = async () => {
    const t = text.trim() ? text : files.length ? "הסתכל על הקובץ שצירפתי ועזור לי איתו." : "";
    const f = files;
    if (!t || streaming) return;
    setText("");
    setFiles([]);
    const ok = await onSend(t, f);
    if (!ok) {
      setText((cur) => cur || t);
      setFiles((cur) => (cur.length ? cur : f));
    }
  };
  return (
    <div className="card p-2 transition-shadow focus-within:border-primary/50 focus-within:shadow-[0_0_0_4px_var(--ring)]">
      {files.length > 0 && (
        <div className="px-2 pt-1">
          <FilePicker files={files} onChange={setFiles} />
        </div>
      )}
      <div className="flex items-end gap-1">
        {allowFiles && <FilePicker files={files} onChange={setFiles} compact />}
        <textarea
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
          rows={1}
          placeholder={placeholder ?? "כתבו שאלה…"}
          className="flex-1 resize-none bg-transparent px-2 py-2 text-[15px] focus:outline-none max-h-56"
          dir={text ? "auto" : undefined}
          aria-label="הודעה"
          maxLength={20000}
        />
        {!streaming && <MicButton lang={speechLang} onText={(t) => setText((cur) => (cur.trim() ? cur.trimEnd() + " " : "") + t)} />}
        {streaming ? (
          <button type="button" onClick={onStop} className="grid h-9 w-9 place-items-center rounded-xl bg-fg text-bg" aria-label="עצירת התשובה" title="עצירה">
            <Square className="h-4 w-4" />
          </button>
        ) : (
          <button type="button" onClick={submit} disabled={!text.trim() && !files.length} className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-fg shadow-sm transition-transform enabled:hover:scale-105 enabled:active:scale-95 disabled:opacity-40" aria-label="שליחה" title="שליחה (Enter)">
            <ArrowUp className="h-[18px] w-[18px]" />
          </button>
        )}
      </div>
    </div>
  );
}

export function ChatError({ error, onClose }: { error: string | null; onClose: () => void }) {
  if (!error) return null;
  return (
    <div className="relative mb-3">
      <Alert tone="danger" title={error} className="pe-11" />
      <button type="button" onClick={onClose} aria-label="סגירת ההודעה" className="hit absolute end-2 top-2 grid h-8 w-8 place-items-center rounded-lg text-danger hover:bg-black/5">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
