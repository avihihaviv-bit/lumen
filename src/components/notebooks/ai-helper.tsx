"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/react";
import { Check, Copy, Loader2, RotateCcw, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { NB_AI_ACTIONS, NB_AI_MAX_INPUT, NB_AI_REPLACES, type NbAiAction } from "@/lib/notebook-ai";
import { contentToText, markdownToHtml } from "@/lib/notebook-content";

type Job = { action: NbAiAction; prompt: string; text: string; whole: boolean; from: number; to: number };
type Run = Job & { out: string; status: "loading" | "streaming" | "done" | "error"; error?: string };

/** What the AI works on: the marked text, or the whole page when nothing is marked. */
export function aiTarget(editor: Editor) {
  const { from, to, empty } = editor.state.selection;
  const marked = empty ? "" : editor.state.doc.textBetween(from, to, "\n", " ").trim();
  if (marked) return { text: marked, whole: false, from, to };
  const text = contentToText(editor.getHTML()).trim();
  return { text, whole: true, from: editor.state.doc.content.size, to: editor.state.doc.content.size };
}

/** The AI helper of a notebook page: run an action, watch the answer arrive, then put it on the page. */
export function useNotebookAI(editor: Editor | null, notebookId: string) {
  const [run, setRun] = useState<Run | null>(null);
  const abort = useRef<AbortController | null>(null);

  const start = useCallback(
    async (job: Job) => {
      abort.current?.abort();
      const ac = new AbortController();
      abort.current = ac;
      setRun({ ...job, out: "", status: "loading" });
      try {
        const r = await fetch("/api/notebooks/ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notebookId, action: job.action, text: job.text.slice(0, NB_AI_MAX_INPUT), whole: job.whole, prompt: job.prompt }),
          signal: ac.signal,
        });
        if (!r.ok || !r.body) {
          const j = (await r.json().catch(() => ({}))) as { error?: string };
          return setRun((x) => x && { ...x, status: "error", error: j.error ?? "ה-AI לא זמין כרגע. נסו שוב." });
        }
        const reader = r.body.getReader();
        const dec = new TextDecoder();
        let out = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          out += dec.decode(value, { stream: true });
          const cut = out.indexOf("[[ERROR]]");
          if (cut >= 0) return setRun((x) => x && { ...x, out: out.slice(0, cut).trim(), status: "error", error: out.slice(cut + 9) });
          setRun((x) => x && { ...x, out, status: "streaming" });
        }
        setRun((x) => x && { ...x, out: out.trim(), status: out.trim() ? "done" : "error", error: out.trim() ? undefined : "התקבלה תשובה ריקה. נסו שוב." });
      } catch (e) {
        if ((e as Error).name !== "AbortError") setRun((x) => x && { ...x, status: "error", error: "אין חיבור. בדקו את האינטרנט ונסו שוב." });
      }
    },
    [notebookId],
  );

  /** Starts an action on what is marked now (or on the whole page). */
  const ask = useCallback(
    (action: NbAiAction, prompt = "") => {
      if (!editor) return;
      const t = aiTarget(editor);
      if (!t.text) return setRun({ action, prompt, ...t, out: "", status: "error", error: "הדף ריק. כתבו משהו או סמנו טקסט — ואז אפשר לבקש מה-AI." });
      if (t.text.length > NB_AI_MAX_INPUT && !t.whole) return setRun({ action, prompt, ...t, out: "", status: "error", error: "הטקסט המסומן ארוך מדי. סמנו חלק קטן יותר." });
      void start({ action, prompt, ...t });
    },
    [editor, start],
  );

  const close = useCallback(() => {
    abort.current?.abort();
    setRun(null);
  }, []);
  useEffect(() => () => abort.current?.abort(), []);

  const panel = run && editor ? <AIPanel editor={editor} run={run} onClose={close} onRetry={() => void start(run)} /> : null;
  return { ask, panel, busy: run?.status === "loading" || run?.status === "streaming" };
}

/** One paragraph replacing text inside a paragraph goes in as inline content (no line break). */
function toInsert(md: string) {
  const html = markdownToHtml(md);
  const one = /^<p>((?:(?!<p>|<\/p>)[\s\S])*)<\/p>$/.exec(html.trim());
  return one ? one[1] : html;
}

function AIPanel({ editor, run, onClose, onRetry }: { editor: Editor; run: Run; onClose: () => void; onRetry: () => void }) {
  const a = NB_AI_ACTIONS[run.action];
  const [copied, setCopied] = useState(false);
  const canReplace = !run.whole && NB_AI_REPLACES.includes(run.action);
  const done = run.status === "done";
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);

  const place = (replace: boolean) => {
    const size = editor.state.doc.content.size;
    const from = Math.min(run.from, size);
    const to = Math.min(run.to, size);
    if (replace) editor.chain().focus().insertContentAt({ from, to }, toInsert(run.out)).run();
    else {
      const $to = editor.state.doc.resolve(to);
      const at = run.whole || $to.depth === 0 ? size : $to.after(1);
      editor.chain().focus().insertContentAt(at, markdownToHtml(run.out)).run();
    }
    onClose();
  };

  return createPortal(
    <section
      role="dialog"
      aria-label={`AI: ${a.label}`}
      dir="rtl"
      className="fixed inset-x-2 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 flex max-h-[min(70vh,34rem)] flex-col rounded-2xl border border-border bg-elevated text-fg shadow-[var(--shadow-lg)] sm:inset-x-auto sm:bottom-6 sm:end-auto sm:start-6 sm:w-[30rem] lg:bottom-6"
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
            {run.whole ? "על כל הדף" : `על הטקסט שסימנת: "${run.text.slice(0, 60)}${run.text.length > 60 ? "…" : ""}"`}
            {run.prompt ? ` · ${run.prompt}` : ""}
          </div>
        </div>
        <button type="button" onClick={onClose} className="hit grid h-9 w-9 place-items-center rounded-lg hover:bg-subtle" aria-label="סגירה">
          <X className="h-4 w-4" />
        </button>
      </header>
      <div className="min-h-24 flex-1 overflow-y-auto px-4 py-3" aria-live="polite" aria-busy={!done && run.status !== "error"}>
        {run.status === "loading" && (
          <div className="flex items-center gap-2 text-sm text-fg-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> חושב…
          </div>
        )}
        {run.out && <div className="nb-doc nb-ai-out text-[15px]" dir="auto" dangerouslySetInnerHTML={{ __html: markdownToHtml(run.out) }} />}
        {run.status === "streaming" && <span className="inline-block h-4 w-1.5 animate-pulse rounded bg-primary align-middle" aria-hidden />}
        {run.status === "error" && <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{run.error}</p>}
      </div>
      <footer className="flex flex-wrap items-center gap-1.5 border-t border-border px-3 py-2">
        {canReplace && (
          <button type="button" disabled={!done} onClick={() => place(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-fg disabled:opacity-50">
            <Check className="h-4 w-4" /> החלפת הטקסט
          </button>
        )}
        <button
          type="button"
          disabled={!done}
          onClick={() => place(false)}
          className={cn("inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold disabled:opacity-50", canReplace ? "border border-border hover:bg-subtle" : "bg-primary text-primary-fg")}
        >
          {canReplace ? "הוספה מתחת" : "הוספה לדף"}
        </button>
        <button
          type="button"
          disabled={!done}
          onClick={() => void navigator.clipboard?.writeText(run.out).then(() => setCopied(true))}
          className="hit grid h-9 w-9 place-items-center rounded-lg hover:bg-subtle disabled:opacity-40"
          aria-label={copied ? "הועתק" : "העתקה"}
          title={copied ? "הועתק" : "העתקה"}
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        </button>
        <button type="button" disabled={!done && run.status !== "error"} onClick={onRetry} className="hit grid h-9 w-9 place-items-center rounded-lg hover:bg-subtle disabled:opacity-40" aria-label="תשובה אחרת" title="תשובה אחרת">
          <RotateCcw className="h-4 w-4" />
        </button>
        <span className="ms-auto text-[11px] text-fg-muted">נכתב ע״י AI — כדאי לבדוק</span>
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
