"use client";
import { Thinking } from "@/components/ui/thinking";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Bot, Check, Copy, Mic, Paperclip, RotateCcw, Square, User, Volume2, VolumeX } from "lucide-react";
import { canSpeak, recognitionCtor, speakMixed, stopSpeaking, type Rec } from "@/lib/speech";
import { Markdown } from "@/components/markdown";
import { FilePicker, type PickedFile } from "@/components/ui/file-picker";
import { Alert } from "@/components/ui/misc";
import { cn } from "@/lib/cn";

export type ChatMessage = { id: string; role: "user" | "assistant"; content: string; attachments?: string[]; error?: boolean };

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
      const userMsg: ChatMessage = { id: `u${Date.now()}`, role: "user", content: text, attachments: files.map((f) => f.name) };
      const asstId = `a${Date.now()}`;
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
          const j = await res.json().catch(() => ({ error: "הבקשה נכשלה" }));
          setMessages((m) => m.filter((x) => x.id !== asstId));
          setError(j.error ?? "הבקשה נכשלה");
          return false;
        }
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        let headerParsed = false;
        let acc = "";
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
              // Nothing was answered: remove both bubbles so the user can retry the same text.
              setMessages((m) => m.filter((x) => x.id !== asstId && x.id !== userMsg.id));
              return false;
            }
            setMessages((m) => m.map((x) => (x.id === asstId ? { ...x, error: true } : x)));
          }
        }
        return true;
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError("החיבור נקטע. נסו שוב.");
        return false;
      } finally {
        setStreaming(false);
        abortRef.current = null;
      }
    },
    [kind, mode, topicId, streaming, onConversation],
  );

  const stop = () => abortRef.current?.abort();
  return { messages, setMessages, send, streaming, stop, error, setError };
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
    <div className="space-y-5 pb-2" aria-live="polite">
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
                    {m.attachments.map((a) => (
                      <span key={a} className="flex items-center gap-1 rounded-md bg-black/10 px-1.5 py-0.5 text-[11px]">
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
  useEffect(() => {
    setSpeech(canSpeak());
    return () => stopSpeaking();
  }, []);
  const btn = "inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs text-fg-muted hover:bg-subtle hover:text-fg";
  return (
    <div className="mt-2 -mb-1 flex gap-1 border-t border-border/60 pt-1.5">
      {speech && (
        <button
          className={btn}
          onClick={() => {
            if (speaking) {
              stopSpeaking();
              setSpeaking(false);
              return;
            }
            setSpeaking(true);
            speakMixed(text, () => setSpeaking(false));
          }}
          aria-pressed={speaking}
        >
          {speaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />} {speaking ? "עצירה" : "הקראה"}
        </button>
      )}
      <button
        className={btn}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {}
        }}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "הועתק" : "העתקה"}
      </button>
    </div>
  );
}

/** Dictation button: speech → text in the composer (browser speech recognition, where supported). */
function MicButton({ lang, onText }: { lang: string; onText: (t: string) => void }) {
  const [on, setOn] = useState(false);
  const [ok, setOk] = useState(false);
  const rec = useRef<Rec | null>(null);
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
    r.onerror = () => setOn(false);
    rec.current = r;
    setOn(true);
    r.start();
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

export function ChatComposer({ onSend, streaming, onStop, placeholder, allowFiles = true, initial = "", speechLang = "he-IL" }: { onSend: (text: string, files: PickedFile[]) => Promise<boolean>; streaming: boolean; onStop: () => void; placeholder?: string; allowFiles?: boolean; initial?: string; speechLang?: string }) {
  const [text, setText] = useState(initial);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(220, el.scrollHeight) + "px";
  }, [text]);
  const submit = async () => {
    const t = text;
    const f = files;
    if (!t.trim()) return;
    setText("");
    setFiles([]);
    const ok = await onSend(t, f);
    if (!ok) {
      setText(t);
      setFiles(f);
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
          dir="auto"
          aria-label="הודעה"
        />
        {!streaming && <MicButton lang={speechLang} onText={(t) => setText((cur) => (cur.trim() ? cur.trimEnd() + " " : "") + t)} />}
        {streaming ? (
          <button onClick={onStop} className="grid h-9 w-9 place-items-center rounded-xl bg-fg text-bg" aria-label="עצירת התשובה" title="עצירה">
            <Square className="h-4 w-4" />
          </button>
        ) : (
          <button onClick={submit} disabled={!text.trim()} className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-fg shadow-sm transition-transform enabled:hover:scale-105 enabled:active:scale-95 disabled:opacity-40" aria-label="שליחה" title="שליחה (Enter)">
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
    <div className="mb-3" onClick={onClose}>
      <Alert tone="danger" title={error} />
    </div>
  );
}
