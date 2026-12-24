"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/react";
import { TableCell, TableHeader } from "@tiptap/extension-table";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Columns3, Combine, Heading, Minus, PaintBucket, Rows3, SplitSquareHorizontal, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";

/** Cell background ("צבע תא"), like Google Docs. Stored as data-bg + inline style. */
const bgAttr = {
  background: {
    default: null as string | null,
    parseHTML: (el: HTMLElement) => {
      const v = el.getAttribute("data-bg");
      return v && CELL_COLORS.some((c) => c.c === v) ? v : null;
    },
    renderHTML: (a: { background?: string | null }) => (a.background ? { "data-bg": a.background, style: `background-color: ${a.background}` } : {}),
  },
};
export const NbTableCell = TableCell.extend({
  addAttributes() {
    return { ...this.parent?.(), ...bgAttr };
  },
});
export const NbTableHeader = TableHeader.extend({
  addAttributes() {
    return { ...this.parent?.(), ...bgAttr };
  },
});

/** Light tints that keep dark text readable (and are softened in dark mode by CSS). */
export const CELL_COLORS = [
  { c: "", name: "בלי צבע" },
  { c: "#fde2e1", name: "אדום בהיר" },
  { c: "#ffe8cc", name: "כתום בהיר" },
  { c: "#fff3bf", name: "צהוב בהיר" },
  { c: "#d3f9d8", name: "ירוק בהיר" },
  { c: "#c5f6fa", name: "תכלת" },
  { c: "#d0ebff", name: "כחול בהיר" },
  { c: "#e5dbff", name: "סגול בהיר" },
  { c: "#ffdeeb", name: "ורוד בהיר" },
  { c: "#e9ecef", name: "אפור בהיר" },
];

/** Every table command in one list, used by the right-click menu and the table bar. */
export function tableCommands(editor: Editor) {
  const c = () => editor.chain().focus();
  return {
    rowAbove: { label: "הוספת שורה מעל", icon: <ArrowUp />, run: () => c().addRowBefore().run() },
    rowBelow: { label: "הוספת שורה מתחת", icon: <ArrowDown />, run: () => c().addRowAfter().run() },
    // RTL table: "before" is the column on the right.
    colRight: { label: "הוספת עמודה מימין", icon: <ArrowRight />, run: () => c().addColumnBefore().run() },
    colLeft: { label: "הוספת עמודה משמאל", icon: <ArrowLeft />, run: () => c().addColumnAfter().run() },
    delRow: { label: "מחיקת שורה", icon: <Rows3 />, run: () => c().deleteRow().run(), danger: true },
    delCol: { label: "מחיקת עמודה", icon: <Columns3 />, run: () => c().deleteColumn().run(), danger: true },
    merge: { label: "מיזוג תאים", icon: <Combine />, run: () => c().mergeCells().run(), can: () => editor.can().mergeCells() },
    split: { label: "פיצול תא", icon: <SplitSquareHorizontal />, run: () => c().splitCell().run(), can: () => editor.can().splitCell() },
    header: { label: "שורת כותרת", icon: <Heading />, run: () => c().toggleHeaderRow().run() },
    even: { label: "רוחב שווה לעמודות", icon: <Minus />, run: () => evenColumns(editor) },
    delTable: { label: "מחיקת הטבלה", icon: <Trash2 />, run: () => c().deleteTable().run(), danger: true },
  };
}
export type TableCmd = { label: string; icon: React.ReactNode; run: () => void; danger?: boolean; can?: () => boolean };

/** Removes custom widths so the columns share the width equally. */
function evenColumns(editor: Editor) {
  const { state } = editor;
  const $p = state.selection.$from;
  for (let d = $p.depth; d > 0; d--) {
    const n = $p.node(d);
    if (n.type.name !== "table") continue;
    const start = $p.before(d);
    const tr = state.tr;
    n.descendants((child, pos) => {
      if (child.attrs.colwidth) tr.setNodeMarkup(start + 1 + pos, undefined, { ...child.attrs, colwidth: null });
    });
    editor.view.dispatch(tr);
    return;
  }
}

export const setCellColor = (editor: Editor, color: string) => editor.chain().focus().setCellAttribute("background", color || null).run();

/** Right-click (or long-press on Android) inside a table: a Google Docs–style menu at the pointer. */
export function TableContextMenu({ editor, at, onClose }: { editor: Editor; at: { x: number; y: number }; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(at);
  const cmds = tableCommands(editor);
  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    setPos({ x: Math.max(8, Math.min(at.x, innerWidth - r.width - 8)), y: Math.max(8, Math.min(at.y, innerHeight - r.height - 8)) });
  }, [at]);
  useEffect(() => {
    const down = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const t = setTimeout(() => document.addEventListener("pointerdown", down), 0);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", onClose, { passive: true, once: true });
    ref.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    return () => {
      clearTimeout(t);
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", onClose);
    };
  }, [onClose]);
  const item = (k: keyof typeof cmds) => {
    const x: TableCmd = cmds[k];
    const enabled = x.can ? x.can() : true;
    return (
      <button
        key={k}
        type="button"
        role="menuitem"
        disabled={!enabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => (x.run(), onClose())}
        className={cn("flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-start text-sm disabled:opacity-40 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0", x.danger ? "text-danger hover:bg-danger-soft" : "hover:bg-subtle")}
      >
        {x.icon} {x.label}
      </button>
    );
  };
  const sep = (k: string) => <div key={k} className="my-1 h-px bg-border" role="separator" />;
  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label="פעולות טבלה"
      dir="rtl"
      onKeyDown={(e) => {
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        const bs = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
        const i = bs.indexOf(document.activeElement as HTMLButtonElement);
        bs[(i + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length]?.focus();
      }}
      className="fixed z-50 w-60 rounded-xl border border-border bg-elevated p-1 text-fg shadow-[var(--shadow-lg)]"
      style={{ top: pos.y, left: pos.x }}
    >
      {item("rowAbove")}
      {item("rowBelow")}
      {item("colRight")}
      {item("colLeft")}
      {sep("s1")}
      {item("delRow")}
      {item("delCol")}
      {sep("s2")}
      {item("merge")}
      {item("split")}
      {item("header")}
      {item("even")}
      {sep("s3")}
      <div className="px-2.5 pb-1 pt-0.5" role="group" aria-labelledby="nb-cell-color">
        <div id="nb-cell-color" className="mb-1 flex items-center gap-1.5 text-xs font-medium text-fg-muted">
          <PaintBucket className="h-3.5 w-3.5" /> צבע תא
        </div>
        <CellColors editor={editor} onPick={onClose} inMenu />
      </div>
      {sep("s4")}
      {item("delTable")}
    </div>,
    document.body,
  );
}

export function CellColors({ editor, onPick, inMenu }: { editor: Editor; onPick?: () => void; inMenu?: boolean }) {
  const cur = (editor.getAttributes("tableCell").background ?? editor.getAttributes("tableHeader").background ?? "") as string;
  return (
    <div className="grid grid-cols-5 gap-1" role={inMenu ? "none" : undefined}>
      {CELL_COLORS.map((x) => (
        <button
          key={x.c || "none"}
          type="button"
          title={x.name}
          aria-label={`צבע תא: ${x.name}`}
          {...(inMenu ? { role: "menuitemradio", "aria-checked": cur === x.c } : { "aria-pressed": cur === x.c })}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => (setCellColor(editor, x.c), onPick?.())}
          className={cn("h-7 w-full rounded-md border", cur === x.c ? "ring-2 ring-primary" : "", x.c ? "border-black/10" : "border-dashed border-border-strong")}
          style={{ background: x.c || "transparent" }}
        />
      ))}
    </div>
  );
}
