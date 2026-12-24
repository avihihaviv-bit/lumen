"use client";
import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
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
  Highlighter,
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

/** A notebook page with a formatting toolbar: headings, colors, highlighter, lists, tables and drawings. */
export function RichPage({ content, onChange, className, bodyClassName, before, autoFocus }: { content: string; onChange: (html: string) => void; className?: string; bodyClassName?: string; before?: React.ReactNode; autoFocus?: boolean }) {
  const change = useRef(onChange);
  change.current = onChange;
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, autolink: true } }),
      TextStyleKit,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TableKit.configure({ table: { resizable: false } }),
      Placeholder.configure({ placeholder: "מתחילים לכתוב כאן…" }),
      Drawing,
    ],
    content: toEditorHtml(content),
    autofocus: autoFocus ? "end" : false,
    editorProps: { attributes: { class: "nb-doc", "aria-label": "תוכן הדף", "aria-multiline": "true", role: "textbox", dir: "auto", spellcheck: "true" } },
    onUpdate: ({ editor }) => change.current(editor.isEmpty ? "" : editor.getHTML()),
  });
  return (
    <>
      {editor ? <Toolbar editor={editor} /> : <div className="h-10 border-b border-border bg-elevated/95" />}
      <div className={bodyClassName}>
        {before}
        {editor ? (
          <EditorContent editor={editor} className={cn("min-h-[32rem] cursor-text", className)} onClick={(e) => e.target === e.currentTarget && editor.commands.focus("end")} />
        ) : (
          <div className={cn("min-h-[32rem]", className)} />
        )}
      </div>
    </>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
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
    <div
      className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-10 -mx-px flex items-center gap-0.5 overflow-x-auto border-b border-border bg-elevated/95 px-1.5 py-1 text-fg shadow-sm backdrop-blur scrollbar-thin print:hidden"
      role="toolbar"
      aria-label="עיצוב הדף"
      dir="rtl"
    >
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
      <Btn label="ציטוט / הדגשת פסקה" active={s.quote} onClick={() => c().toggleBlockquote().run()}>
        <Quote />
      </Btn>
      <Sep />
      <TableMenu editor={editor} inTable={s.table} />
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
function Pop({ label, icon, active, children, wide }: { label: string; icon: React.ReactNode; active?: boolean; children: (close: () => void) => React.ReactNode; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  const place = () => {
    const r = ref.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 6, right: Math.max(8, Math.min(window.innerWidth - r.right, window.innerWidth - 240)) });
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
        className={cn("hit inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg transition [&_svg]:h-4 [&_svg]:w-4", wide ? "px-2" : "w-9", active || open ? "bg-primary-soft text-primary" : "hover:bg-subtle")}
      >
        {icon}
      </button>
      {open && pos && (
        <div data-pop role="dialog" aria-label={label} className="fixed z-50 rounded-xl border border-border bg-elevated p-2 text-fg shadow-[var(--shadow-lg)]" style={{ top: pos.top, right: pos.right }} dir="rtl">
          {children(() => setOpen(false))}
        </div>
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

function TableMenu({ editor, inTable }: { editor: Editor; inTable: boolean }) {
  const [hover, setHover] = useState<[number, number]>([3, 3]);
  const c = () => editor.chain().focus();
  return (
    <Pop label="טבלה" icon={<><TableIcon /> <span className="text-sm">טבלה</span></>} active={inTable} wide>
      {(close) =>
        inTable ? (
          <div className="grid w-52 gap-0.5 text-sm">
            {(
              [
                ["שורה מעל", () => c().addRowBefore().run()],
                ["שורה מתחת", () => c().addRowAfter().run()],
                ["עמודה מימין", () => c().addColumnBefore().run()],
                ["עמודה משמאל", () => c().addColumnAfter().run()],
                ["שורת כותרת (הפעלה / כיבוי)", () => c().toggleHeaderRow().run()],
                ["מיזוג / פיצול תאים", () => c().mergeOrSplit().run()],
                ["מחיקת שורה", () => c().deleteRow().run()],
                ["מחיקת עמודה", () => c().deleteColumn().run()],
                ["מחיקת הטבלה", () => c().deleteTable().run()],
              ] as const
            ).map(([t, run], k) => (
              <button key={t} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => (run(), close())} className={cn("rounded-lg px-2.5 py-2 text-start hover:bg-subtle", k >= 6 && "text-danger")}>
                {t}
              </button>
            ))}
          </div>
        ) : (
          <div className="w-56">
            <div className="mb-2 text-center text-sm font-medium">
              טבלה {hover[1]} × {hover[0]}
            </div>
            <div className="grid grid-cols-6 gap-1" dir="rtl" onMouseLeave={() => setHover([3, 3])}>
              {Array.from({ length: 36 }, (_, k) => {
                const r = Math.floor(k / 6) + 1;
                const col = (k % 6) + 1;
                const on = r <= hover[0] && col <= hover[1];
                return (
                  <button
                    key={k}
                    type="button"
                    aria-label={`טבלה של ${r} שורות ו-${col} עמודות`}
                    onMouseEnter={() => setHover([r, col])}
                    onFocus={() => setHover([r, col])}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => (c().insertTable({ rows: r, cols: col, withHeaderRow: true }).run(), close())}
                    className={cn("h-7 rounded border transition", on ? "border-primary bg-primary-soft" : "border-border bg-subtle")}
                  />
                );
              })}
            </div>
            <p className="mt-2 text-center text-xs text-fg-muted">בוחרים כמה שורות ועמודות</p>
          </div>
        )
      }
    </Pop>
  );
}
