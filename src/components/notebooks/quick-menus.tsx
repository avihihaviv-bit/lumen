"use client";
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useEditorState, type Editor } from "@tiptap/react";
import { AArrowDown, AArrowUp, Bold, Highlighter, Italic, Sparkles, Underline } from "lucide-react";
import { cn } from "@/lib/cn";
import { AIActions } from "./ai-helper";
import { addBlocks, freshLine, oneStep, resizeText, setBlock, setList, setQuote } from "./editor-commands";
import type { NbAiAction } from "@/lib/notebook-ai";

export type SlashItem = { id: string; label: string; emoji: string; keys: string; run: (e: Editor) => void };

/** Items of the "/" menu. Files and AI come from the page (they need its upload inputs and AI helper). */
export function slashItems(o: { pickImage: () => void; pickFile: () => void; draw: () => void; ai: (a: NbAiAction) => void }): SlashItem[] {
  return [
    { id: "p", label: "טקסט רגיל", emoji: "¶", keys: "טקסט פסקה text", run: (e) => setBlock(e, "p") },
    { id: "h2", label: "כותרת", emoji: "H", keys: "כותרת heading h2", run: (e) => setBlock(e, "h2") },
    { id: "h3", label: "כותרת משנה", emoji: "h", keys: "כותרת משנה subheading h3", run: (e) => setBlock(e, "h3") },
    { id: "ul", label: "רשימה", emoji: "•", keys: "רשימה תבליטים list bullet", run: (e) => setList(e, "bulletList") },
    { id: "ol", label: "רשימה ממוספרת", emoji: "1.", keys: "רשימה ממוספרת מספרים numbered", run: (e) => setList(e, "orderedList") },
    { id: "todo", label: "רשימת משימות", emoji: "☑️", keys: "משימות צק ליסט וי todo check", run: (e) => setList(e, "taskList") },
    { id: "table", label: "טבלה", emoji: "📊", keys: "טבלה table", run: (e) => (freshLine(e), e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: false }).run()) },
    { id: "img", label: "תמונה", emoji: "🖼️", keys: "תמונה image photo צילום", run: () => o.pickImage() },
    { id: "file", label: "קובץ", emoji: "📎", keys: "קובץ file pdf צירוף", run: () => o.pickFile() },
    { id: "draw", label: "צורות וציור על הדף", emoji: "✏️", keys: "ציור צורות draw shapes", run: () => o.draw() },
    { id: "drawbox", label: "ציור בתיבה בין השורות", emoji: "🖼️", keys: "ציור צורות תיבה מסגרת drawing box", run: (e) => addBlocks(e, [{ type: "drawing" }]) },
    { id: "quote", label: "ציטוט / הדגשה", emoji: "❝", keys: "ציטוט quote", run: (e) => setQuote(e) },
    { id: "hr", label: "קו מפריד", emoji: "—", keys: "קו מפריד divider hr", run: (e) => addBlocks(e, [{ type: "horizontalRule" }]) },
    { id: "ai-continue", label: "AI: המשך לכתוב", emoji: "✨", keys: "ai בינה המשך continue", run: () => o.ai("continue") },
    { id: "ai-summary", label: "AI: סכם את הדף", emoji: "✨", keys: "ai בינה סיכום summary", run: () => o.ai("summary") },
    { id: "ai-quiz", label: "AI: שאלות תרגול", emoji: "✨", keys: "ai בינה שאלות מבחן quiz", run: () => o.ai("quiz") },
    { id: "ai-tips", label: "AI: דף טיפים למבחן", emoji: "🎯", keys: "ai בינה טיפים מבחן tips", run: () => o.ai("tips") },
    { id: "ai-mistakes", label: "AI: טעויות נפוצות", emoji: "⚠️", keys: "ai בינה טעויות נפוצות mistakes", run: () => o.ai("mistakes") },
  ];
}

/** Text before the cursor that opens the menu: "/" at the start of a word, then up to 20 letters. */
function slashQuery(e: Editor): { q: string; from: number } | null {
  const { $from, empty } = e.state.selection;
  if (!empty || $from.parent.type.name !== "paragraph" || e.isActive("table")) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc");
  const m = /(?:^|\s)\/([^\s/]{0,20})$/.exec(before);
  return m ? { q: m[1], from: $from.pos - m[1].length - 1 } : null;
}

/** Re-renders on scroll and resize while `on`, so a menu placed next to the text stays next to it. */
function useFollowScroll(on: boolean) {
  const [n, tick] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    if (!on) return;
    // Scrolling inside the menu itself doesn't move the text.
    const go = (e: Event) => !(e.target instanceof Element && e.target.closest("[role=listbox]")) && tick();
    window.addEventListener("scroll", go, { capture: true, passive: true });
    window.addEventListener("resize", go);
    return () => {
      window.removeEventListener("scroll", go, { capture: true });
      window.removeEventListener("resize", go);
    };
  }, [on]);
  return n;
}

export type SlashHandle = { onKey: (ev: KeyboardEvent) => boolean };

/** The "/" menu, as in Google Docs and Notion: type / and pick what to add. */
export const SlashMenu = forwardRef<SlashHandle, { editor: Editor; items: SlashItem[] }>(function SlashMenu({ editor, items }, ref) {
  const st = useEditorState({ editor, selector: ({ editor: e }) => ({ s: e.isFocused ? slashQuery(e) : null, pos: e.state.selection.from }) });
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [i, setI] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const q = st.s?.q.toLowerCase() ?? "";
  const shown = st.s && dismissed !== st.s.from ? items.filter((x) => !q || x.label.toLowerCase().includes(q) || x.keys.toLowerCase().includes(q)) : [];
  const open = shown.length > 0;
  useFollowScroll(open);
  useEffect(() => setI(0), [q]);
  useEffect(() => {
    if (!st.s) setDismissed(null);
  }, [st.s]);

  const pick = (x: SlashItem) => {
    if (!st.s) return;
    editor.chain().focus().deleteRange({ from: st.s.from, to: st.pos }).run();
    oneStep(editor, () => x.run(editor));
  };
  useImperativeHandle(ref, () => ({
    onKey: (ev) => {
      if (!open) return false;
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        setI((k) => (k + (ev.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length);
        return true;
      }
      if (ev.key === "Enter" || ev.key === "Tab") {
        pick(shown[Math.min(i, shown.length - 1)]);
        return true;
      }
      if (ev.key === "Escape") {
        setDismissed(st.s!.from);
        return true;
      }
      return false;
    },
  }));
  useEffect(() => listRef.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: "nearest" }), [i]);

  if (!open || !st.s) return null;
  const c = editor.view.coordsAtPos(st.s.from);
  const top = c.bottom + 6 + 300 > innerHeight ? Math.max(8, c.top - 306) : c.bottom + 6;
  return createPortal(
    <div
      ref={listRef}
      role="listbox"
      aria-label="הוספה מהירה"
      dir="rtl"
      className="fixed z-50 max-h-[300px] w-60 overflow-y-auto rounded-xl border border-border bg-elevated p-1 text-fg shadow-[var(--shadow-lg)]"
      style={{ top, left: Math.max(8, Math.min(c.left - 200, innerWidth - 248)) }}
    >
      <div className="px-2 pb-1 pt-0.5 text-[11px] text-fg-muted">הוספה מהירה · ↑↓ ו-Enter</div>
      {shown.map((x, k) => (
        <button
          key={x.id}
          type="button"
          role="option"
          data-i={k}
          aria-selected={k === i}
          onMouseDown={(e) => e.preventDefault()}
          onMouseEnter={() => setI(k)}
          onClick={() => pick(x)}
          className={cn("flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-start text-sm", k === i ? "bg-primary-soft text-primary" : "hover:bg-subtle")}
        >
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-border bg-bg text-xs font-bold" aria-hidden>
            {x.emoji}
          </span>
          {x.label}
        </button>
      ))}
    </div>,
    document.body,
  );
});

/** Small menu over marked text: bold, italic, underline, marker and the AI. */
export function SelectionBubble({ editor, onAI }: { editor: Editor; onAI: (a: NbAiAction, prompt?: string) => void }) {
  const st = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const { from, to, empty } = e.state.selection;
      const text = !empty && !(e.state.selection as { node?: unknown }).node && e.state.doc.textBetween(from, to, " ").trim().length > 0;
      return { has: !!text, focused: e.isFocused, from, to, bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"), mark: e.isActive("highlight") };
    },
  });
  const [ai, setAi] = useState(false);
  const show = st.has && (st.focused || ai);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  // Mouse up / touch end: only then show (not while dragging the selection).
  const [settled, setSettled] = useState(true);
  useEffect(() => {
    const down = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && (setSettled(false), setAi(false));
    const up = () => setTimeout(() => setSettled(true), 10);
    document.addEventListener("pointerdown", down);
    document.addEventListener("pointerup", up);
    document.addEventListener("keyup", up);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("keyup", up);
    };
  }, []);
  const scrolled = useFollowScroll(show && settled);
  useLayoutEffect(() => {
    if (!show || !settled) return setPos(null);
    const a = editor.view.coordsAtPos(st.from);
    const b = editor.view.coordsAtPos(st.to);
    const w = ref.current?.offsetWidth ?? 200;
    const h = ref.current?.offsetHeight ?? 44;
    const coarse = matchMedia("(pointer: coarse)").matches;
    // On phones the system's copy/paste menu sits above the selection, so ours goes below.
    let top = coarse ? b.bottom + 12 : a.top - h - 8;
    if (top < 72) top = b.bottom + 10;
    if (top + h > innerHeight - 8) top = Math.max(72, a.top - h - 8);
    const mid = (Math.min(a.left, b.left) + Math.max(a.right, b.right)) / 2;
    setPos({ top, left: Math.max(8, Math.min(mid - w / 2, innerWidth - w - 8)) });
  }, [show, st.from, st.to, settled, editor, ai, scrolled]);
  if (!show || !settled) return null;
  const c = () => editor.chain().focus();
  const b = (label: string, on: boolean, run: () => void, icon: React.ReactNode) => (
    <button type="button" aria-label={label} title={label} aria-pressed={on} onMouseDown={(e) => e.preventDefault()} onClick={() => oneStep(editor, run)} className={cn("grid h-9 w-9 place-items-center rounded-lg [&_svg]:h-4 [&_svg]:w-4", on ? "bg-primary-soft text-primary" : "hover:bg-subtle")}>
      {icon}
    </button>
  );
  return createPortal(
    <div ref={ref} role="toolbar" aria-label="עיצוב הטקסט המסומן" dir="rtl" className="fixed z-40 rounded-xl border border-border bg-elevated p-1 text-fg shadow-[var(--shadow-lg)]" style={pos ? { top: pos.top, left: pos.left } : { top: -999, left: -999 }}>
      {ai ? (
        <AIActions compact onPick={(a, p) => (setAi(false), onAI(a, p))} />
      ) : (
        <div className="flex items-center gap-0.5">
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setAi(true)} className="inline-flex h-9 items-center gap-1 rounded-lg bg-primary-soft px-2.5 text-sm font-semibold text-primary">
            <Sparkles className="h-4 w-4" /> AI
          </button>
          {b("הגדלת הטקסט", false, () => resizeText(editor, 1), <AArrowUp className="!h-5 !w-5" />)}
          {b("הקטנת הטקסט", false, () => resizeText(editor, -1), <AArrowDown className="!h-5 !w-5" />)}
          {b("מודגש", st.bold, () => c().toggleBold().run(), <Bold />)}
          {b("נטוי", st.italic, () => c().toggleItalic().run(), <Italic />)}
          {b("קו תחתון", st.underline, () => c().toggleUnderline().run(), <Underline />)}
          {b("מרקר", st.mark, () => (st.mark ? c().unsetHighlight().run() : c().setHighlight({ color: "#fef08a" }).run()), <Highlighter />)}
        </div>
      )}
    </div>,
    document.body,
  );
}
