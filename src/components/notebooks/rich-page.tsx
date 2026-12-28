"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { NbAiAction } from "@/lib/notebook-ai";
import { createPortal } from "react-dom";
import { EditorContent, Extension, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import { TextStyleKit } from "@tiptap/extension-text-style";
import { Highlight } from "@tiptap/extension-highlight";
import { TextAlign } from "@tiptap/extension-text-align";
import { Placeholder } from "@tiptap/extensions";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Combine,
  Heading,
  Highlighter,
  PaintBucket,
  ListChecks,
  Sparkles,
  Plus,
  Trash2,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Italic,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  RemoveFormatting,
  Shapes,
  Strikethrough,
  Table as TableIcon,
  Underline,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { toEditorHtml } from "@/lib/notebook-content";
import { Drawing } from "./drawing-node";
import { NotebookFile, NotebookImage, insertUploaded, uploadToNotebook } from "./attachments";
import { CellColors, NbTableCell, NbTableHeader, TableContextMenu, tableCommands, type TableCmd } from "./table-tools";
import { AIActions, useNotebookAI } from "./ai-helper";
import { SelectionBubble, SlashMenu, slashItems, type SlashHandle } from "./quick-menus";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { CellSelection } from "@tiptap/pm/tables";
import { NOTEBOOK_FILE_TYPES } from "@/lib/notebooks";
import { useToast } from "@/components/ui/toast";

const TEXT_COLORS = [
  { c: "", name: "רגיל" },
  { c: "#dc2626", name: "אדום" },
  { c: "#ea580c", name: "כתום" },
  { c: "#ca8a04", name: "צהוב" },
  { c: "#16a34a", name: "ירוק" },
  { c: "#0284c7", name: "כחול" },
  { c: "#4f46e5", name: "סגול" },
  { c: "#db2777", name: "ורוד" },
  { c: "#6b7280", name: "אפור" },
];
const MARKERS = [
  { c: "", name: "בלי" },
  { c: "#fef08a", name: "צהוב" },
  { c: "#bbf7d0", name: "ירוק" },
  { c: "#bae6fd", name: "כחול" },
  { c: "#fbcfe8", name: "ורוד" },
  { c: "#fed7aa", name: "כתום" },
  { c: "#ddd6fe", name: "סגול" },
];

const TAB = "\u00a0\u00a0\u00a0\u00a0";

/**
 * Tab in a notebook: in a table → next cell (a new row after the last one); in a list → indent the item;
 * anywhere else → 4 spaces. Shift+Tab goes back / removes the spaces. Non-breaking spaces, so they survive saving.
 */
const TabKey = Extension.create({
  name: "notebookTab",
  priority: 1000,
  addKeyboardShortcuts() {
    return {
      Tab: () => {
        const e = this.editor;
        if (e.isActive("table")) return e.commands.goToNextCell() || e.chain().addRowAfter().goToNextCell().run();
        if (e.isActive("listItem") && e.commands.sinkListItem("listItem")) return true;
        return e.commands.insertContent({ type: "text", text: TAB });
      },
      "Shift-Tab": () => {
        const e = this.editor;
        if (e.isActive("table")) return e.commands.goToPreviousCell() || true;
        if (e.isActive("listItem") && e.commands.liftListItem("listItem")) return true;
        const { $from, empty } = e.state.selection;
        if (!empty) return true;
        const before = $from.parent.textBetween(Math.max(0, $from.parentOffset - 4), $from.parentOffset);
        const n = /[\u00a0 ]*$/.exec(before)?.[0].length ?? 0;
        if (n) e.commands.deleteRange({ from: $from.pos - n, to: $from.pos });
        return true;
      },
    };
  },
});

/** A notebook page with a formatting toolbar: headings, colors, highlighter, lists, tables and drawings. */
export function RichPage({ notebookId, content, onChange, className, bodyClassName, before, autoFocus }: { notebookId: string; content: string; onChange: (html: string) => void; className?: string; bodyClassName?: string; before?: React.ReactNode; autoFocus?: boolean }) {
  const change = useRef(onChange);
  change.current = onChange;
  const toast = useToast();
  const [uploading, setUploading] = useState(0);
  const editorRef = useRef<Editor | null>(null);
  const slash = useRef<SlashHandle>(null);
  const imgInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [ctx, setCtx] = useState<{ x: number; y: number } | null>(null);
  const closeCtx = useCallback(() => setCtx(null), []);
  /** Uploads files one after another and puts each on the page. */
  const upload = useRef(async (files: File[], pos?: number) => {});
  upload.current = async (files: File[], pos?: number) => {
    const ed = editorRef.current;
    if (!ed || !files.length) return;
    for (const f of files.slice(0, 10)) {
      setUploading((n) => n + 1);
      try {
        insertUploaded(ed, await uploadToNotebook(notebookId, f), pos);
        pos = undefined;
      } catch (e) {
        toast({ tone: "error", title: "לא הועלה", body: (e as Error).message });
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, autolink: true } }),
      TextStyleKit,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TableKit.configure({ table: { resizable: true, cellMinWidth: 48, lastColumnResizable: false }, tableCell: false, tableHeader: false }),
      NbTableCell,
      NbTableHeader,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: "מתחילים לכתוב כאן…" }),
      Drawing,
      NotebookImage,
      NotebookFile,
      TabKey,
    ],
    content: toEditorHtml(content),
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: { class: "nb-doc", "aria-label": "תוכן הדף", "aria-multiline": "true", role: "textbox", dir: "auto", spellcheck: "true" },
      handleKeyDown: (_view, e) => slash.current?.onKey(e) ?? false,
      // Right-click (long-press on Android) in a table: the table menu, as in Google Docs.
      handleDOMEvents: {
        contextmenu: (view, e) => {
          const cell = (e.target as HTMLElement).closest("td,th");
          if (!cell || !view.dom.contains(cell)) return false;
          e.preventDefault();
          if (!(view.state.selection instanceof CellSelection)) {
            const at = view.posAtCoords({ left: e.clientX, top: e.clientY });
            if (at) editorRef.current?.commands.setTextSelection(at.pos);
          }
          setCtx({ x: e.clientX, y: e.clientY });
          return true;
        },
      },
      // Pasted or dropped images and files are uploaded and placed on the page.
      handlePaste: (_view, e) => {
        const files = [...(e.clipboardData?.files ?? [])];
        if (!files.length) return false;
        e.preventDefault();
        void upload.current(files);
        return true;
      },
      handleDrop: (view, e, _slice, moved) => {
        const files = [...((e as DragEvent).dataTransfer?.files ?? [])];
        if (moved || !files.length) return false;
        e.preventDefault();
        const at = view.posAtCoords({ left: (e as DragEvent).clientX, top: (e as DragEvent).clientY });
        void upload.current(files, at?.pos);
        return true;
      },
    },
    onUpdate: ({ editor }) => change.current(editor.isEmpty && editor.state.doc.childCount < 2 ? "" : editor.getHTML()),
  });
  editorRef.current = editor;
  const ai = useNotebookAI(editor, notebookId);
  const items = useMemo(() => slashItems({ pickImage: () => imgInput.current?.click(), pickFile: () => fileInput.current?.click(), ai: (a) => ai.ask(a) }), [ai]);
  const picked = (e: React.ChangeEvent<HTMLInputElement>) => {
    void upload.current([...(e.target.files ?? [])]);
    e.target.value = "";
  };
  return (
    <>
      <input ref={imgInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={picked} />
      <input ref={fileInput} type="file" accept={Object.keys(NOTEBOOK_FILE_TYPES).join(",")} multiple hidden onChange={picked} />
      {editor ? (
        <Toolbar editor={editor} onImage={() => imgInput.current?.click()} onFile={() => fileInput.current?.click()} uploading={uploading > 0} onAI={ai.ask} aiBusy={ai.busy} />
      ) : (
        <div className="h-10 border-b border-border bg-elevated/95" />
      )}
      {editor && <SlashMenu ref={slash} editor={editor} items={items} />}
      {editor && <SelectionBubble editor={editor} onAI={ai.ask} />}
      {editor && ctx && <TableContextMenu editor={editor} at={ctx} onClose={closeCtx} />}
      {ai.panel}
      <div className={bodyClassName}>
        {before}
        {editor ? (
          <EditorContent editor={editor} className={cn("min-h-[32rem] cursor-text", className)} onClick={(e) => e.target === e.currentTarget && editor.commands.focus("end")} />
        ) : (
          <div className={cn("min-h-[32rem]", className)} />
        )}
        {editor && <PageLength editor={editor} />}
      </div>
    </>
  );
}

const LINES_STEP = 10;

/** Empty lines at the end of the page. */
function blankTail(e: Editor) {
  const { doc } = e.state;
  let n = 0;
  while (n < doc.childCount && doc.child(doc.childCount - 1 - n).type.name === "paragraph" && !doc.child(doc.childCount - 1 - n).childCount) n++;
  return n;
}

/** Makes the page longer or shorter. The lines are real empty paragraphs, so they are saved and any of them can be tapped and written on. */
function PageLength({ editor }: { editor: Editor }) {
  const blank = useEditorState({ editor, selector: ({ editor: e }) => blankTail(e) });
  /** Line height, the height the page has at least, and the height its content really takes. */
  const measure = () => {
    const css = getComputedStyle(editor.view.dom);
    const box = editor.view.dom.getBoundingClientRect();
    const used = (editor.view.dom.lastElementChild?.getBoundingClientRect().bottom ?? box.top) - box.top;
    return { lh: parseFloat(css.lineHeight) || 32, min: parseFloat(css.minHeight) || 0, used, free: box.height - used };
  };
  const add = () => {
    const { lh, free } = measure();
    // A short page already shows blank paper under the text: fill that too, so the page itself grows.
    const n = Math.max(0, Math.round(free / lh)) + LINES_STEP;
    const { state, view } = editor;
    view.dispatch(state.tr.insert(state.doc.content.size, Array.from({ length: n }, () => state.schema.nodes.paragraph.create())));
  };
  const remove = () => {
    const { lh, min, used } = measure();
    const { state, view } = editor;
    const n = Math.min(used - LINES_STEP * lh <= min ? blank : LINES_STEP, blank, state.doc.childCount - 1);
    // An empty paragraph takes two positions. Only blank lines are ever removed.
    if (n > 0) view.dispatch(state.tr.delete(state.doc.content.size - n * 2, state.doc.content.size));
  };
  return (
    <div className="flex h-[calc(var(--lh)*2)] items-center justify-center gap-2 font-sans print:hidden" dir="rtl">
      <button type="button" onClick={add} className="hit inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-elevated px-4 text-sm font-semibold text-fg shadow-sm hover:bg-muted">
        <Plus className="h-4 w-4" /> עוד {LINES_STEP} שורות
      </button>
      {blank >= LINES_STEP && (
        <button type="button" onClick={remove} className="hit inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-elevated px-3 text-sm text-fg-muted hover:bg-muted">
          <Minus className="h-4 w-4" /> פחות שורות
        </button>
      )}
    </div>
  );
}

function Toolbar({ editor, onImage, onFile, uploading, onAI, aiBusy }: { editor: Editor; onImage: () => void; onFile: () => void; uploading: boolean; onAI: (a: NbAiAction, prompt?: string) => void; aiBusy: boolean }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      todo: e.isActive("taskList"),
      table: e.isActive("table"),
      right: e.isActive({ textAlign: "right" }),
      center: e.isActive({ textAlign: "center" }),
      left: e.isActive({ textAlign: "left" }),
      color: (e.getAttributes("textStyle").color as string | undefined) ?? "",
      marker: (e.getAttributes("highlight").color as string | undefined) ?? "",
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const c = () => editor.chain().focus();
  const block = s.h2 ? "h2" : s.h3 ? "h3" : "p";

  return (
    <div className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-10 -mx-px border-b border-border bg-elevated/95 text-fg shadow-sm backdrop-blur print:hidden" dir="rtl">
    <div className="flex items-center gap-0.5 overflow-x-auto px-1.5 py-1 scrollbar-thin md:flex-wrap md:overflow-x-visible" role="toolbar" aria-label="עיצוב הדף">
      <Pop label="עוזר AI" icon={<>{aiBusy ? <Loader2 className="animate-spin" /> : <Sparkles />} <span className="text-sm font-semibold">AI</span></>} wide accent>
        {(close) => <AIActions onPick={(a, p) => (close(), onAI(a, p))} />}
      </Pop>
      <Sep />
      <Btn label="ביטול" onClick={() => c().undo().run()} disabled={!s.canUndo}>
        <Undo2 />
      </Btn>
      <Btn label="חזרה" onClick={() => c().redo().run()} disabled={!s.canRedo}>
        <Redo2 />
      </Btn>
      <Sep />
      <select
        value={block}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "p") c().setParagraph().run();
          else c().setHeading({ level: v === "h2" ? 2 : 3 }).run();
        }}
        aria-label="סוג טקסט"
        className="h-8 shrink-0 rounded-lg border border-border bg-elevated px-1.5 text-sm"
      >
        <option value="p">טקסט</option>
        <option value="h2">כותרת</option>
        <option value="h3">כותרת משנה</option>
      </select>
      <Sep />
      <Btn label="מודגש" active={s.bold} onClick={() => c().toggleBold().run()}>
        <Bold />
      </Btn>
      <Btn label="נטוי" active={s.italic} onClick={() => c().toggleItalic().run()}>
        <Italic />
      </Btn>
      <Btn label="קו תחתון" active={s.underline} onClick={() => c().toggleUnderline().run()}>
        <Underline />
      </Btn>
      <Btn label="קו חוצה" active={s.strike} onClick={() => c().toggleStrike().run()}>
        <Strikethrough />
      </Btn>
      <Sep />
      <Palette
        label="צבע טקסט"
        icon={
          <span className="flex flex-col items-center leading-none">
            <span className="text-[15px] font-bold">א</span>
            <span className="mt-0.5 h-1 w-4 rounded-full" style={{ background: s.color || "currentColor" }} />
          </span>
        }
        colors={TEXT_COLORS}
        current={s.color}
        onPick={(col) => (col ? c().setColor(col).run() : c().unsetColor().run())}
        swatch={(col) => <span className="text-base font-bold" style={{ color: col || undefined }}>א</span>}
      />
      <Palette
        label="מרקר"
        icon={
          <span className="flex flex-col items-center leading-none">
            <Highlighter className="h-4 w-4" />
            <span className="mt-0.5 h-1 w-4 rounded-full" style={{ background: s.marker || "#fef08a" }} />
          </span>
        }
        colors={MARKERS}
        current={s.marker}
        onPick={(col) => (col ? c().setHighlight({ color: col }).run() : c().unsetHighlight().run())}
        swatch={(col) => <span className="block h-5 w-5 rounded" style={{ background: col || "transparent", border: col ? undefined : "1px dashed currentColor" }} />}
      />
      <Sep />
      <Btn label="יישור לימין" active={s.right} onClick={() => c().setTextAlign("right").run()}>
        <AlignRight />
      </Btn>
      <Btn label="מרכוז" active={s.center} onClick={() => c().setTextAlign("center").run()}>
        <AlignCenter />
      </Btn>
      <Btn label="יישור לשמאל" active={s.left} onClick={() => c().setTextAlign("left").run()}>
        <AlignLeft />
      </Btn>
      <Sep />
      <Btn label="רשימה" active={s.bullet} onClick={() => c().toggleBulletList().run()}>
        <List />
      </Btn>
      <Btn label="רשימה ממוספרת" active={s.ordered} onClick={() => c().toggleOrderedList().run()}>
        <ListOrdered />
      </Btn>
      <Btn label="רשימת משימות (וי)" active={s.todo} onClick={() => c().toggleTaskList().run()}>
        <ListChecks />
      </Btn>
      <Btn label="ציטוט / הדגשת פסקה" active={s.quote} onClick={() => c().toggleBlockquote().run()}>
        <Quote />
      </Btn>
      <Sep />
      <TableMenu editor={editor} inTable={s.table} />
      <Btn label="הוספת תמונה" onClick={onImage} wide disabled={uploading}>
        <ImageIcon /> <span className="text-sm">תמונה</span>
      </Btn>
      <Btn label="צירוף קובץ" onClick={onFile} wide disabled={uploading}>
        <Paperclip /> <span className="text-sm">קובץ</span>
      </Btn>
      {uploading && (
        <span className="inline-flex shrink-0 items-center gap-1 px-1 text-xs text-fg-muted" role="status">
          <Loader2 className="h-4 w-4 animate-spin" /> מעלה…
        </span>
      )}
      <Btn label="צורות וציור" onClick={() => c().insertContent([{ type: "drawing" }, { type: "paragraph" }]).run()} wide>
        <Shapes /> <span className="text-sm">צורות</span>
      </Btn>
      <Btn label="קו מפריד" onClick={() => c().setHorizontalRule().run()}>
        <Minus />
      </Btn>
      <Btn label="ניקוי עיצוב" onClick={() => c().unsetAllMarks().clearNodes().run()}>
        <RemoveFormatting />
      </Btn>
    </div>
    {s.table && <TableBar editor={editor} />}
    </div>
  );
}

function Btn({ label, active, disabled, onClick, children, wide }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "hit inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg transition disabled:opacity-35 [&_svg]:h-4 [&_svg]:w-4",
        wide ? "px-2" : "w-8",
        active ? "bg-primary-soft text-primary" : "hover:bg-subtle",
      )}
    >
      {children}
    </button>
  );
}

const Sep = () => <span className="mx-0.5 h-6 w-px shrink-0 bg-border" aria-hidden />;

/** A button that opens a small popover; closes on outside click or Escape. */
function Pop({ label, icon, active, children, wide, accent }: { label: string; icon: React.ReactNode; active?: boolean; children: (close: () => void) => React.ReactNode; wide?: boolean; accent?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  // After it opens, measure it and keep it fully on screen (8px margin on both sides).
  useLayoutEffect(() => {
    const el = popRef.current;
    if (!open || !el || !pos) return;
    const r = el.getBoundingClientRect();
    const right = Math.min(Math.max(8, pos.right), Math.max(8, window.innerWidth - r.width - 8));
    if (right !== pos.right) setPos({ ...pos, right });
  }, [open, pos]);
  const place = () => {
    const r = ref.current?.getBoundingClientRect();
    // Below the button, kept inside the screen (popovers are up to ~240px wide).
    if (r) setPos({ top: r.bottom + 6, right: Math.min(Math.max(8, window.innerWidth - r.right), Math.max(8, window.innerWidth - 248)) });
  };
  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => {
      const t = e.target as Element;
      if (!t.closest?.("[data-pop]") && !ref.current?.contains(t)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    // The toolbar is sticky, so the popover follows its button when the page scrolls.
    document.addEventListener("pointerdown", off);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", off);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);
  const toggle = () => {
    place();
    setOpen((o) => !o);
  };
  return (
    <>
      <button
        ref={ref}
        type="button"
        title={label}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        onMouseDown={(e) => e.preventDefault()}
        onClick={toggle}
        className={cn("hit inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg transition [&_svg]:h-4 [&_svg]:w-4", wide ? "px-2" : "w-9", active || open ? "bg-primary-soft text-primary" : accent ? "bg-primary-soft/60 text-primary hover:bg-primary-soft" : "hover:bg-subtle")}
      >
        {icon}
      </button>
      {/* Rendered at the page level: inside the toolbar (blur + horizontal scroll) a fixed popover gets clipped. */}
      {open &&
        pos &&
        createPortal(
          <div ref={popRef} data-pop role="dialog" aria-label={label} className="fixed z-50 max-w-[calc(100vw-1rem)] rounded-xl border border-border bg-elevated p-2 text-fg shadow-[var(--shadow-lg)]" style={{ top: pos.top, right: pos.right }} dir="rtl">
            {children(() => setOpen(false))}
          </div>,
          document.body,
        )}
    </>
  );
}

function Palette({ label, icon, colors, current, onPick, swatch }: { label: string; icon: React.ReactNode; colors: { c: string; name: string }[]; current: string; onPick: (c: string) => void; swatch: (c: string) => React.ReactNode }) {
  return (
    <Pop label={label} icon={icon} active={!!current}>
      {(close) => (
        <div className="grid grid-cols-5 gap-1">
          {colors.map((x) => (
            <button
              key={x.c || "none"}
              type="button"
              title={x.name}
              aria-label={x.name}
              aria-pressed={current === x.c}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => (onPick(x.c), close())}
              className={cn("grid h-9 w-9 place-items-center rounded-lg", current === x.c ? "bg-primary-soft ring-2 ring-primary" : "hover:bg-subtle")}
            >
              {swatch(x.c)}
            </button>
          ))}
        </div>
      )}
    </Pop>
  );
}

/** Inserts a new table, as in Google Docs: move over the grid (or tap a square) to choose columns × rows. */
function TableMenu({ editor, inTable }: { editor: Editor; inTable: boolean }) {
  const [size, setSize] = useState<[number, number]>([0, 0]);
  const c = () => editor.chain().focus();
  if (inTable)
    return (
      <Btn label="טבלה (הסמן כבר בתוך טבלה — הכלים בשורה למטה)" active onClick={() => {}} wide>
        <TableIcon /> <span className="text-sm">טבלה</span>
      </Btn>
    );
  const N = 8;
  return (
    <Pop label="טבלה" icon={<><TableIcon /> <span className="text-sm">טבלה</span></>} wide>
      {(close) => (
        <div className="w-[15.5rem]">
          <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${N}, minmax(0, 1fr))` }} onMouseLeave={() => setSize([0, 0])}>
            {Array.from({ length: N * N }, (_, k) => {
              const r = Math.floor(k / N) + 1;
              const col = (k % N) + 1;
              const on = r <= size[0] && col <= size[1];
              return (
                <button
                  key={k}
                  type="button"
                  aria-label={`טבלה של ${r} שורות ו-${col} עמודות`}
                  onMouseEnter={() => setSize([r, col])}
                  onFocus={() => setSize([r, col])}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => (c().insertTable({ rows: r, cols: col, withHeaderRow: false }).run(), close())}
                  className={cn("aspect-square rounded-[3px] border", on ? "border-primary bg-primary-soft" : "border-border-strong/60 bg-bg")}
                />
              );
            })}
          </div>
          <div className="mt-2 text-center text-sm font-semibold tabular-nums" aria-live="polite">
            {size[0] ? `${size[1]} × ${size[0]}` : "בחרו גודל"}
            <span className="ms-1 text-xs font-normal text-fg-muted">{size[0] ? `(${size[1]} עמודות, ${size[0]} שורות)` : ""}</span>
          </div>
        </div>
      )}
    </Pop>
  );
}

/** Shown under the toolbar while the cursor is in a table (on phones there is no right-click). */
function TableBar({ editor }: { editor: Editor }) {
  const t = tableCommands(editor);
  const item = (x: TableCmd, short: string) => (
    <button
      key={x.label}
      type="button"
      title={x.label}
      aria-label={x.label}
      disabled={x.can ? !x.can() : false}
      onMouseDown={(e) => e.preventDefault()}
      onClick={x.run}
      className={cn("hit inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-medium transition disabled:opacity-40 [&_svg]:h-4 [&_svg]:w-4", x.danger ? "text-danger hover:bg-danger-soft" : "bg-elevated hover:bg-primary-soft hover:text-primary")}
    >
      {x.icon} {short}
    </button>
  );
  return (
    <div className="flex items-center gap-1 overflow-x-auto border-t border-border bg-primary-soft/40 px-1.5 py-1 scrollbar-thin" role="toolbar" aria-label="כלי טבלה">
      <span className="flex shrink-0 items-center gap-1 px-1 text-xs font-semibold text-primary">
        <TableIcon className="h-4 w-4" /> טבלה
      </span>
      {item(t.rowAbove, "שורה מעל")}
      {item(t.rowBelow, "שורה מתחת")}
      {item(t.colRight, "עמודה מימין")}
      {item(t.colLeft, "עמודה משמאל")}
      <Pop label="צבע תא" icon={<><PaintBucket /> <span className="text-sm">צבע</span></>} wide>
        {(close) => (
          <div className="w-52">
            <CellColors editor={editor} onPick={close} />
          </div>
        )}
      </Pop>
      {item(t.merge, "מיזוג")}
      {item(t.split, "פיצול")}
      {item(t.header, "כותרת")}
      {item(t.even, "רוחב שווה")}
      {item(t.delRow, "שורה")}
      {item(t.delCol, "עמודה")}
      {item(t.delTable, "מחיקה")}
      <span className="hidden shrink-0 px-1 text-[11px] text-fg-muted lg:inline">טיפ: קליק ימני על תא · גוררים קו בין עמודות לשינוי רוחב</span>
    </div>
  );
}
