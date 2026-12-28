"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/react";
import type { Transaction } from "@tiptap/pm/state";
import { ArrowUp, Check, Copy, Plus, Replace, RotateCcw, Sparkles, Square, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Thinking } from "@/components/ui/thinking";
import { NB_AI_ACTIONS, NB_AI_MAX_INPUT, NB_AI_REPLACES, trimTurns, type NbAiAction } from "@/lib/notebook-ai";
import { contentToText, markdownToHtml } from "@/lib/notebook-content";

/** What the chat is about: the action that opened it and the text it works on. */
type Job = { action: NbAiAction; prompt: string; text: string; whole: boolean };
type Turn = { q: string; out: string; status: "loading" | "streaming" | "done" | "error"; error?: string; placed?: "added" | "replaced" };
type Chat = { job: Job; turns: Turn[] };
/** Where answers go on the page. Kept up to date while the page changes. `after`: the end of what was last added. */
type Range = { from: number; to: number; after: number | null };

const FOLLOWUPS = ["תפרט עוד", "תן לי תרגול", "תן עוד דוגמה", "תסביר פשוט יותר"];

/** What the AI works on: the marked text, or the whole page when nothing is marked. */
export function aiTarget(editor: Editor) {
  const { from, to, empty } = editor.state.selection;
  const marked = empty ? "" : editor.state.doc.textBetween(from, to, "\n", " ").trim();
  if (marked) return { text: marked, whole: false, from, to };
  const text = contentToText(editor.getHTML()).trim();
  return { text, whole: true, from: editor.state.doc.content.size, to: editor.state.doc.content.size };
}

/** The AI helper of a notebook page: run an action, keep talking about it (or about anything), and put answers on the page. */
export function useNotebookAI(editor: Editor | null, notebookId: string) {
  const [chat, setChat] = useState<Chat | null>(null);
  const abort = useRef<AbortController | null>(null);
  const range = useRef<Range>({ from: 0, to: 0, after: null });

  // The page can change while the chat is open (typing, or answers put on it): follow the text the chat is about.
  useEffect(() => {
    if (!editor) return;
    const follow = ({ transaction: tr }: { transaction: Transaction }) => {
      if (!tr.docChanged) return;
      const r = range.current;
      range.current = { from: tr.mapping.map(r.from, -1), to: tr.mapping.map(r.to, 1), after: r.after === null ? null : tr.mapping.map(r.after, 1) };
    };
    editor.on("transaction", follow);
    return () => void editor.off("transaction", follow);
  }, [editor]);

  /** Asks for the answer to `q` (empty: the opening action), after the turns in `before`. */
  const send = useCallback(
    async (job: Job, before: Turn[], q: string) => {
      abort.current?.abort();
      const ac = new AbortController();
      abort.current = ac;
      setChat({ job, turns: [...before, { q, out: "", status: "loading" }] });
      // Only the last turn changes, and only while this request is the current one.
      const last = (patch: Partial<Turn>) => {
        if (abort.current === ac) setChat((c) => c && { ...c, turns: c.turns.map((t, i) => (i === c.turns.length - 1 ? { ...t, ...patch } : t)) });
      };
      let out = "";
      const said = trimTurns(before.filter((t) => t.status === "done").map((t) => ({ q: t.q, a: t.out })));
      try {
        const r = await fetch("/api/notebooks/ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notebookId, action: job.action, text: job.text.slice(0, NB_AI_MAX_INPUT), whole: job.whole, prompt: job.prompt, ...(said.length ? { followup: q, turns: said } : {}) }),
          signal: ac.signal,
        });
        if (!r.ok || !r.body) {
          const j = (await r.json().catch(() => ({}))) as { error?: string };
          return last({ status: "error", error: j.error ?? "ה-AI לא זמין כרגע. נסו שוב." });
        }
        const reader = r.body.getReader();
        const dec = new TextDecoder();
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          out += dec.decode(value, { stream: true });
          const cut = out.indexOf("[[ERROR]]");
          if (cut >= 0) return last({ out: out.slice(0, cut).trim(), status: "error", error: out.slice(cut + 9) });
          last({ out, status: "streaming" });
        }
        last({ out: out.trim(), status: out.trim() ? "done" : "error", error: out.trim() ? undefined : "התקבלה תשובה ריקה. נסו שוב." });
      } catch (e) {
        // Stopped by the student: what already arrived stays.
        if ((e as Error).name === "AbortError") last(out.trim() ? { out: out.trim(), status: "done" } : { status: "error", error: "התשובה נעצרה." });
        else last({ status: "error", error: "אין חיבור. בדקו את האינטרנט ונסו שוב." });
      }
    },
    [notebookId],
  );

  /** Opens a new chat with an action on what is marked now (or on the whole page). */
  const ask = useCallback(
    (action: NbAiAction, prompt = "") => {
      if (!editor) return;
      const { from, to, ...t } = aiTarget(editor);
      range.current = { from, to, after: null };
      const job = { action, prompt, ...t };
      const stop = (error: string) => {
        abort.current?.abort();
        abort.current = null;
        setChat({ job, turns: [{ q: "", out: "", status: "error", error }] });
      };
      if (!t.text && action !== "ask") return stop("הדף ריק. כתבו משהו או סמנו טקסט — ואז אפשר לבקש מה-AI. אפשר גם לשאול כאן למטה כל שאלה.");
      if (t.text.length > NB_AI_MAX_INPUT && !t.whole) return stop("הטקסט המסומן ארוך מדי. סמנו חלק קטן יותר.");
      void send(job, [], "");
    },
    [editor, send],
  );

  const followUp = (q: string) => {
    if (!chat) return;
    const good = chat.turns.filter((t) => t.status === "done");
    // Nothing was answered yet: this is the opening question.
    if (!good.length) void send({ ...chat.job, action: "ask", prompt: q, text: chat.job.text.slice(0, NB_AI_MAX_INPUT) }, [], "");
    else void send(chat.job, good, q);
  };
  const retry = () => {
    if (!chat) return;
    void send(chat.job, chat.turns.slice(0, -1), chat.turns[chat.turns.length - 1].q);
  };
  const place = (k: number, replace: boolean) => {
    const turn = chat?.turns[k];
    if (!editor || !chat || !turn) return;
    const size = editor.state.doc.content.size;
    const clamp = (n: number) => Math.min(n, size);
    const r = range.current;
    if (replace) editor.commands.insertContentAt({ from: clamp(r.from), to: clamp(r.to) }, toInsert(turn.out));
    else {
      const $to = editor.state.doc.resolve(clamp(r.to));
      const at = chat.job.whole ? size : r.after !== null ? clamp(r.after) : $to.depth === 0 ? size : $to.after(1);
      editor.commands.insertContentAt(at, markdownToHtml(turn.out));
      // The next answer goes after this one, not before it.
      range.current = { ...range.current, after: at + editor.state.doc.content.size - size };
    }
    setChat((c) => c && { ...c, turns: c.turns.map((t, i) => (i === k ? { ...t, placed: replace ? "replaced" : "added" } : t)) });
  };

  const close = useCallback(() => {
    const ac = abort.current;
    abort.current = null;
    ac?.abort();
    setChat(null);
  }, []);
  useEffect(
    () => () => {
      const ac = abort.current;
      abort.current = null;
      ac?.abort();
    },
    [],
  );

  const status = chat?.turns[chat.turns.length - 1].status;
  const panel = chat && editor ? <AIPanel chat={chat} onClose={close} onRetry={retry} onSend={followUp} onStop={() => abort.current?.abort()} onPlace={place} /> : null;
  return { ask, panel, busy: status === "loading" || status === "streaming" };
}

/** One paragraph replacing text inside a paragraph goes in as inline content (no line break). */
function toInsert(md: string) {
  const html = markdownToHtml(md);
  const one = /^<p>((?:(?!<p>|<\/p>)[\s\S])*)<\/p>$/.exec(html.trim());
  return one ? one[1] : html;
}

function AIPanel({ chat, onClose, onRetry, onSend, onStop, onPlace }: { chat: Chat; onClose: () => void; onRetry: () => void; onSend: (q: string) => void; onStop: () => void; onPlace: (k: number, replace: boolean) => void }) {
  const { job, turns } = chat;
  const a = NB_AI_ACTIONS[job.action];
  const [q, setQ] = useState("");
  const [copied, setCopied] = useState<number | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const follow = useRef(true);
  const canReplace = !job.whole && NB_AI_REPLACES.includes(job.action);
  const last = turns[turns.length - 1];
  const busy = last.status === "loading" || last.status === "streaming";

  useEffect(() => {
    // Escape closes, but not on top of a question that is being written.
    const k = (e: KeyboardEvent) => e.key === "Escape" && !input.current?.value.trim() && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  // Follow the answer as it is written, unless the student scrolled up to read.
  const lastAuto = useRef(0);
  const count = useRef(0);
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    // Higher than where we last put it: the student moved it (the scroll event itself can come too late).
    if (el.scrollTop < lastAuto.current - 8 && el.scrollHeight - el.scrollTop - el.clientHeight > 24) follow.current = false;
    if (turns.length !== count.current) follow.current = true;
    count.current = turns.length;
    if (!follow.current) return;
    el.scrollTop = el.scrollHeight;
    lastAuto.current = el.scrollTop;
  }, [turns]);
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 120)}px`;
  }, [q]);

  const submit = () => {
    const text = q.trim();
    if (!text || busy) return;
    setQ("");
    setCopied(null);
    onSend(text);
  };
  const small = "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold";

  return createPortal(
    <section
      role="dialog"
      aria-label={`AI: ${a.label}`}
      dir="rtl"
      className="fixed inset-x-2 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 flex max-h-[min(70dvh,38rem)] flex-col rounded-2xl border border-border bg-elevated text-fg shadow-[var(--shadow-lg)] sm:inset-x-auto sm:bottom-6 sm:end-auto sm:start-6 sm:w-[30rem] lg:bottom-6"
    >
      <header className="flex items-center gap-2 border-b border-border px-3 py-2">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary-soft text-primary">
          <Sparkles className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="font-semibold">
            {a.emoji} {a.label}
          </div>
          <div className="truncate text-xs text-fg-muted">
            {!job.text ? "שאלה חופשית" : job.whole ? "על כל הדף" : `על הטקסט שסימנת: "${job.text.slice(0, 60)}${job.text.length > 60 ? "…" : ""}"`}
            {job.prompt ? ` · ${job.prompt}` : ""}
          </div>
        </div>
        <button type="button" onClick={onClose} className="hit grid h-9 w-9 place-items-center rounded-lg hover:bg-subtle" aria-label="סגירה">
          <X className="h-4 w-4" />
        </button>
      </header>
      <div
        ref={list}
        className="scrollbar-thin min-h-24 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-3"
        role="log"
        aria-label="השיחה עם ה-AI"
        aria-busy={busy}
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 24) follow.current = true;
        }}
      >
        {turns.map((t, k) => (
          <div key={k}>
            {t.q && (
              <p className="mb-2 ms-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-ee-md bg-primary px-3 py-2 text-sm text-primary-fg" dir="auto">
                {t.q}
              </p>
            )}
            {t.status === "loading" && <Thinking />}
            {t.out && <div className="nb-doc nb-ai-out text-[15px]" style={{ minHeight: 0 }} dir="auto" dangerouslySetInnerHTML={{ __html: markdownToHtml(t.out) }} />}
            {t.status === "streaming" && <span className="inline-block h-4 w-1.5 animate-pulse rounded bg-primary align-middle" aria-hidden />}
            {t.status === "error" && (
              <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">
                {t.error}
              </p>
            )}
            {(t.status === "done" || (t.status === "error" && k === turns.length - 1)) && (
              <div className="mt-2 flex flex-wrap items-center gap-1">
                {t.status === "done" && (
                  <>
                    {canReplace && (
                      <button type="button" onClick={() => onPlace(k, true)} className={cn(small, "bg-primary-soft text-primary")}>
                        {t.placed === "replaced" ? <Check className="h-3.5 w-3.5" /> : <Replace className="h-3.5 w-3.5" />} {t.placed === "replaced" ? "הוחלף" : "החלפת הטקסט"}
                      </button>
                    )}
                    <button type="button" disabled={t.placed === "added"} onClick={() => onPlace(k, false)} className={cn(small, canReplace ? "border border-border hover:bg-subtle" : "bg-primary-soft text-primary")}>
                      {t.placed === "added" ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />} {t.placed === "added" ? "נוסף לדף" : canReplace ? "הוספה מתחת" : "הוספה לדף"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void navigator.clipboard?.writeText(t.out).then(() => setCopied(k))}
                      className="hit grid h-8 w-8 place-items-center rounded-lg hover:bg-subtle"
                      aria-label={copied === k ? "הועתק" : "העתקה"}
                      title={copied === k ? "הועתק" : "העתקה"}
                    >
                      {copied === k ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </button>
                  </>
                )}
                {k === turns.length - 1 && (
                  <button type="button" onClick={onRetry} className="hit grid h-8 w-8 place-items-center rounded-lg hover:bg-subtle" aria-label="תשובה אחרת" title="תשובה אחרת">
                    <RotateCcw className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      <footer className="border-t border-border px-3 pb-2 pt-2">
        {last.status === "done" && (
          <div className="scrollbar-thin mb-2 flex gap-1.5 overflow-x-auto pb-0.5">
            {FOLLOWUPS.map((f) => (
              <button key={f} type="button" onClick={() => (setCopied(null), onSend(f))} className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs font-medium hover:border-primary hover:bg-primary-soft hover:text-primary">
                {f}
              </button>
            ))}
          </div>
        )}
        <form
          className="flex items-end gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <textarea
            ref={input}
            value={q}
            rows={1}
            maxLength={500}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
              e.preventDefault();
              submit();
            }}
            placeholder="להמשיך לכתוב ל-AI, על הדף או על כל דבר…"
            aria-label="הודעה ל-AI"
            dir={q ? "auto" : "rtl"}
            className="scrollbar-thin min-h-10 min-w-0 flex-1 resize-none rounded-xl border border-border bg-bg px-3 py-2 text-base leading-snug sm:text-sm"
          />
          {busy ? (
            <button type="button" onClick={onStop} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-fg text-bg" aria-label="עצירה" title="עצירה">
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button type="submit" disabled={!q.trim()} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-fg disabled:opacity-40" aria-label="שליחה" title="שליחה">
              <ArrowUp className="h-4 w-4" />
            </button>
          )}
        </form>
        <p className="mt-1.5 text-[11px] text-fg-muted">נכתב ע״י AI — כדאי לבדוק. השיחה נמחקת כשסוגרים; מה שחשוב, מוסיפים לדף.</p>
      </footer>
    </section>,
    document.body,
  );
}

/** The list of AI actions (toolbar menu and selection bubble). */
export function AIActions({ onPick, compact }: { onPick: (a: NbAiAction, prompt?: string) => void; compact?: boolean }) {
  const [q, setQ] = useState("");
  const keys = (Object.keys(NB_AI_ACTIONS) as NbAiAction[]).filter((k) => k !== "ask");
  return (
    <div className={cn("flex flex-col", compact ? "w-56" : "w-64")}>
      <form
        className="mb-1.5 flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) onPick("ask", q.trim());
        }}
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="מה לעשות? למשל: תן דוגמה נוספת"
          aria-label="בקשה חופשית מה-AI"
          maxLength={500}
          className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-bg px-2 text-sm"
        />
        <button type="submit" disabled={!q.trim()} className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-fg disabled:opacity-40" aria-label="שליחה">
          <Sparkles className="h-4 w-4" />
        </button>
      </form>
      {keys.map((k) => (
        <button
          key={k}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(k)}
          className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-start text-sm hover:bg-subtle"
        >
          <span className="w-5 text-center" aria-hidden>
            {NB_AI_ACTIONS[k].emoji}
          </span>
          <span className="flex-1">{NB_AI_ACTIONS[k].label}</span>
        </button>
      ))}
    </div>
  );
}
