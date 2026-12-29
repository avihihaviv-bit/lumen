"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Node, NodeViewWrapper, ReactNodeViewRenderer, mergeAttributes, type NodeViewProps } from "@tiptap/react";
import { AArrowDown, AArrowUp, ArrowUpLeft, Check, Circle, Minus, MousePointer2, Pencil, PenLine, Square, Trash2, Triangle, Type, Undo2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { LINE, SHAPE_TEXT_MAX, fitFont, textArea } from "@/lib/shape-text";

/** One shape in a drawing. Coordinates are in a 800-wide box, so a drawing scales with the page. */
export type Shape = {
  t: "rect" | "ellipse" | "tri" | "line" | "arrow" | "pen" | "text";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  c: string;
  f?: boolean;
  w?: number;
  pts?: number[];
  /** The words: of a label, or written inside a rectangle, circle or triangle. */
  s?: string;
  /** How much bigger or smaller than usual the words are. */
  fs?: number;
};
type Tool = Shape["t"] | "select";

export const W = 800;
/** "ink" follows the page: dark on light paper, light on dark paper. */
export const DRAW_COLORS = ["ink", "#ef4444", "#f97316", "#eab308", "#22c55e", "#0ea5e9", "#6366f1", "#ec4899"];
const TOOLS: { t: Tool; label: string; icon: React.ReactNode }[] = [
  { t: "select", label: "בחירה והזזה", icon: <MousePointer2 className="h-4 w-4" /> },
  { t: "rect", label: "מלבן", icon: <Square className="h-4 w-4" /> },
  { t: "ellipse", label: "עיגול", icon: <Circle className="h-4 w-4" /> },
  { t: "tri", label: "משולש", icon: <Triangle className="h-4 w-4" /> },
  { t: "line", label: "קו", icon: <Minus className="h-4 w-4 -rotate-45" /> },
  { t: "arrow", label: "חץ", icon: <ArrowUpLeft className="h-4 w-4" /> },
  { t: "pen", label: "ציור חופשי", icon: <Pencil className="h-4 w-4" /> },
  { t: "text", label: "טקסט", icon: <Type className="h-4 w-4" /> },
];

type Closed = Shape & { t: "rect" | "ellipse" | "tri" };
/** Shapes that have an inside to write in. */
const isClosed = (s: Shape | undefined): s is Closed => !!s && (s.t === "rect" || s.t === "ellipse" || s.t === "tri");

export const box = (s: Shape) => {
  if (s.t === "pen" && s.pts?.length) {
    const xs = s.pts.filter((_, i) => i % 2 === 0);
    const ys = s.pts.filter((_, i) => i % 2 === 1);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }
  if (s.t === "text") {
    // The words are written from their point to the left.
    const k = s.fs ?? 1;
    const w = Math.max(30, (s.s?.length ?? 1) * 13 * k);
    return { x: s.x1 - w, y: s.y1 - 24 * k, w, h: 30 * k };
  }
  return { x: Math.min(s.x1, s.x2), y: Math.min(s.y1, s.y2), w: Math.abs(s.x2 - s.x1), h: Math.abs(s.y2 - s.y1) };
};
const hit = (s: Shape, x: number, y: number) => {
  const b = box(s);
  return x >= b.x - 10 && x <= b.x + b.w + 10 && y >= b.y - 10 && y <= b.y + b.h + 10;
};
const move = (s: Shape, dx: number, dy: number): Shape => ({ ...s, x1: s.x1 + dx, y1: s.y1 + dy, x2: s.x2 + dx, y2: s.y2 + dy, pts: s.pts?.map((v, i) => v + (i % 2 ? dy : dx)) });

export function ShapeSvg({ s, selected }: { s: Shape; selected?: boolean }) {
  const ink = s.c === "ink" ? "var(--paper-ink)" : s.c;
  const common = { style: { stroke: ink, fill: s.f ? `color-mix(in srgb, ${ink} 33%, transparent)` : "none" }, strokeWidth: s.w ?? 3, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const b = box(s);
  let el: React.ReactNode;
  switch (s.t) {
    case "rect":
      el = <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={6} {...common} />;
      break;
    case "ellipse":
      el = <ellipse cx={b.x + b.w / 2} cy={b.y + b.h / 2} rx={b.w / 2} ry={b.h / 2} {...common} />;
      break;
    case "tri":
      el = <polygon points={`${b.x + b.w / 2},${b.y} ${b.x + b.w},${b.y + b.h} ${b.x},${b.y + b.h}`} {...common} />;
      break;
    case "line":
      el = <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} {...common} />;
      break;
    case "arrow": {
      const a = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
      const L = 16;
      const p = (d: number) => `${s.x2 - L * Math.cos(a + d)},${s.y2 - L * Math.sin(a + d)}`;
      el = (
        <g {...common}>
          <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} />
          <polyline points={`${p(0.45)} ${s.x2},${s.y2} ${p(-0.45)}`} style={{ fill: "none" }} />
        </g>
      );
      break;
    }
    case "pen":
      el = <polyline points={(s.pts ?? []).join(" ")} {...common} style={{ ...common.style, fill: "none" }} />;
      break;
    case "text":
      el = (
        <text x={s.x1} y={s.y1} style={{ fill: ink, unicodeBidi: "plaintext" }} fontSize={24 * (s.fs ?? 1)} fontWeight={600} direction="rtl" textAnchor="start">
          {s.s}
        </text>
      );
      break;
  }
  return (
    <g>
      {el}
      {selected && <rect x={b.x - 6} y={b.y - 6} width={b.w + 12} height={b.h + 12} fill="none" stroke="#6366f1" strokeDasharray="6 4" strokeWidth={1.5} />}
    </g>
  );
}

/** The text inside a shape. HTML over the drawing (not SVG text), so it wraps and can be typed in. */
function ShapeText({ s, editing, onChange, onDone }: { s: Closed; editing: boolean; onChange: (v: string) => void; onDone: () => void }) {
  const input = useRef<HTMLTextAreaElement>(null);
  const text = s.s ?? "";
  const a = textArea(s.t, box(s));
  const u = (n: number) => `${(n / W) * 100}cqw`;
  const font = fitFont(text, a) * (s.fs ?? 1);
  // The text box grows with the words, so they stay in the middle of the shape while typing.
  useEffect(() => {
    const el = input.current;
    if (!editing || !el) return;
    el.style.height = "0";
    el.style.height = `${el.scrollHeight}px`;
  }, [editing, text, font]);
  useEffect(() => {
    const el = input.current;
    if (!editing || !el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, [editing]);
  if (!editing && !text) return null;
  const type = "w-full whitespace-pre-wrap break-words text-center font-semibold";
  return (
    <div className="pointer-events-none absolute flex items-center justify-center" style={{ left: u(a.x), top: u(a.y), width: u(a.w), height: u(a.h), fontSize: u(font), lineHeight: LINE }}>
      {editing ? (
        <textarea
          ref={input}
          value={text}
          rows={1}
          maxLength={SHAPE_TEXT_MAX}
          dir="auto"
          aria-label="הטקסט שבתוך הצורה"
          onChange={(e) => onChange(e.target.value)}
          onBlur={onDone}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape") onDone();
          }}
          className={cn(type, "pointer-events-auto block resize-none overflow-hidden border-0 bg-transparent p-0 shadow-none outline-none focus:ring-0")}
          // Under 16px, iPhones zoom the whole page in on focus.
          style={{ lineHeight: LINE, fontSize: "max(1em, 16px)" }}
        />
      ) : (
        <div dir="auto" className={type}>
          {text}
        </div>
      )}
    </div>
  );
}

type BoardProps = {
  shapes: Shape[];
  /** Changes with the same `step` (one drag, one time of writing) are taken back together. */
  save: (next: Shape[], step?: string) => void;
  /** Takes back the last change. */
  undo: () => void;
  canUndo: boolean;
  /** Height of the drawing, in its own units. */
  h: number;
  setH?: (h: number) => void;
  remove: () => void;
  editable: boolean;
  /** Straight on the page, over the text: no frame, and the tools are at the bottom of the screen. */
  layer?: boolean;
  open: boolean;
  setOpen: (v: boolean) => void;
  outlined?: boolean;
  /** The shape that was tapped to open the tools, if any. */
  tapped?: React.RefObject<number | null>;
  root: React.RefObject<HTMLDivElement | null>;
};

/** Where shapes are drawn: the tools, the shapes and the writing in them. */
function Board({ shapes, save, undo, canUndo, h, setH, remove, editable, layer, open, setOpen, outlined, tapped, root }: BoardProps) {
  const [tool, setTool] = useState<Tool>("rect");
  const [color, setColor] = useState(DRAW_COLORS[0]);
  const [fill, setFill] = useState(false);
  const [draft, setDraft] = useState<Shape | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [moving, setMoving] = useState<{ x: number; y: number; shapes: Shape[]; step: string } | null>(null);
  /** The shape being written in. */
  const [writing, setWriting] = useState<number | null>(null);
  const tap = useRef<{ x: number; y: number; k: number | null; again: boolean } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const close = useRef(setOpen);
  close.current = setOpen;
  const active = editable && open;

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const to = e.target as globalThis.Node;
      // The scroll bar belongs to the whole page.
      if (root.current?.contains(to) || bar.current?.contains(to) || to === document.documentElement || (to as Element).closest?.("[data-draw]")) return;
      close.current(false);
      setSel(null);
      setWriting(null);
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [open, root]);

  useEffect(() => {
    const k = tapped?.current ?? null;
    if (!open || !tapped || k === null) return;
    tapped.current = null;
    setTool("select");
    setSel(k);
  }, [open, tapped]);

  // When not editing, the empty space under the shapes is not kept.
  const bottom = Math.max(0, ...shapes.map((s) => box(s).y + box(s).h)) + 12;
  const shownH = layer || active || !shapes.length ? h : Math.min(h, Math.max(40, Math.ceil(bottom)));

  const pt = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect();
    // Kept inside the drawing, also when the finger or the mouse leaves it.
    const keep = (n: number, max: number) => Math.round(Math.min(max, Math.max(0, n)));
    return { x: keep(((e.clientX - r.left) / r.width) * W, W), y: keep(((e.clientY - r.top) / r.height) * shownH, shownH) };
  };
  const at = (x: number, y: number) => {
    for (let i = shapes.length - 1; i >= 0; i--) if (hit(shapes[i], x, y)) return i;
    return null;
  };
  /** Selects a shape; the toolbar then shows its own color and fill. */
  const choose = (k: number | null) => {
    setSel(k);
    if (k === null || !shapes[k]) return;
    setColor(shapes[k].c);
    if (isClosed(shapes[k])) setFill(!!shapes[k].f);
  };
  const removeShape = (k: number) => {
    save(shapes.filter((_, i) => i !== k));
    setSel(null);
    setWriting(null);
  };
  const editLabel = (k: number) => {
    const s = prompt("עריכת הטקסט", shapes[k].s ?? "");
    if (s === null) return;
    if (!s.trim()) removeShape(k);
    else save(shapes.map((q, i) => (i === k ? { ...q, s: s.trim().slice(0, 80) } : q)));
  };
  const takeBack = () => {
    undo();
    setSel(null);
    setWriting(null);
  };
  const finish = () => {
    setOpen(false);
    setSel(null);
    setWriting(null);
  };
  /** Makes the words of the selected shape bigger or smaller. */
  const resize = (by: number) => {
    if (sel === null) return;
    save(shapes.map((s, i) => (i === sel ? { ...s, fs: Math.min(4, Math.max(0.5, Math.round((s.fs ?? 1) * by * 100) / 100)) } : s)));
  };
  // Delete removes the selected shape, not the whole drawing.
  const onDelete = useRef<(e: KeyboardEvent) => void>(() => {});
  onDelete.current = (e) => {
    if (!active || writing !== null) return;
    if (layer && (e.ctrlKey || e.metaKey) && e.code === "KeyZ" && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      return takeBack();
    }
    if (layer && e.key === "Escape") return finish();
    if (sel === null || (e.key !== "Delete" && e.key !== "Backspace")) return;
    e.preventDefault();
    e.stopPropagation();
    removeShape(sel);
  };
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => onDelete.current(e);
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [open]);
  /** The least height that still shows every shape. */
  const minH = Math.max(160, Math.ceil(bottom));
  const write = (k: number) => {
    setSel(k);
    setWriting(k);
  };
  /** First tap on a drawing in the page: opens it for editing, with the tapped shape selected. */
  const start = (e: React.MouseEvent) => {
    if (!editable || open) return;
    const { x, y } = pt(e);
    const k = at(x, y);
    setOpen(true);
    setTool("select");
    choose(k);
  };

  const down = (e: React.PointerEvent) => {
    // A second finger scrolls or zooms the page.
    if (!active || !e.isPrimary) return;
    e.preventDefault();
    setWriting(null);
    const { x, y } = pt(e);
    const k = at(x, y);
    tap.current = { x, y, k, again: k !== null && k === sel };
    if (tool === "select") {
      choose(k);
      if (k !== null) {
        (e.target as Element).setPointerCapture?.(e.pointerId);
        setMoving({ x, y, shapes, step: `move${e.timeStamp}` });
      }
      return;
    }
    if (tool === "text") {
      if (k !== null && isClosed(shapes[k])) return; // a tap inside a shape writes in it (see up)
      const s = prompt("מה לכתוב?")?.trim();
      if (s) save([...shapes, { t: "text", x1: x, y1: y, x2: x, y2: y, c: color, s: s.slice(0, 80) }]);
      return;
    }
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setDraft({ t: tool, x1: x, y1: y, x2: x, y2: y, c: color, f: fill && ["rect", "ellipse", "tri"].includes(tool), w: 3, pts: tool === "pen" ? [x, y] : undefined });
  };
  const moveP = (e: React.PointerEvent) => {
    if (moving && sel !== null) {
      const { x, y } = pt(e);
      // A shape can't be dragged out of the drawing, where it could not be reached again.
      const b = box(moving.shapes[sel]);
      const keep = (d: number, from: number, size: number, max: number) => Math.min(Math.max(d, Math.min(0, -from)), Math.max(0, max - from - size));
      const dx = keep(x - moving.x, b.x, b.w, W);
      const dy = keep(y - moving.y, b.y, b.h, h);
      save(moving.shapes.map((s, i) => (i === sel ? move(s, dx, dy) : s)), moving.step);
      return;
    }
    if (!draft) return;
    const { x, y } = pt(e);
    setDraft(draft.t === "pen" ? { ...draft, pts: [...(draft.pts ?? []), x, y] } : { ...draft, x2: x, y2: y });
  };
  const up = (e: React.PointerEvent) => {
    setMoving(null);
    // A tap (no dragging) inside a shape: write in it. With the select tool, the first tap only selects.
    const d = tap.current;
    tap.current = null;
    if (d && d.k !== null && e.type === "pointerup" && isClosed(shapes[d.k]) && (tool !== "select" || d.again) && tool !== "pen") {
      const { x, y } = pt(e);
      if (Math.hypot(x - d.x, y - d.y) < 8) {
        setDraft(null);
        write(d.k);
        return;
      }
    }
    if (d && d.again && d.k !== null && e.type === "pointerup" && tool === "select" && shapes[d.k]?.t === "text") {
      const { x, y } = pt(e);
      if (Math.hypot(x - d.x, y - d.y) < 8) return editLabel(d.k);
    }
    if (!draft) return;
    // The browser took the finger for scrolling: nothing was drawn.
    if (e.type === "pointercancel") return setDraft(null);
    const b = box(draft);
    if (draft.t === "pen" ? (draft.pts?.length ?? 0) > 4 : b.w + b.h > 8) save([...shapes, draft]);
    setDraft(null);
  };

  const iconBtn = (active: boolean) => cn("hit grid h-8 w-8 place-items-center rounded-lg transition", active ? "bg-primary text-primary-fg" : "hover:bg-subtle");

  const tools = active && (
        <div
          ref={bar}
          className={cn(
            "scrollbar-thin flex items-center gap-1 overflow-x-auto rounded-xl border border-border bg-elevated p-1.5 text-fg sm:flex-wrap print:hidden [&>*]:shrink-0",
            layer
              ? "fixed inset-x-2 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-4xl shadow-[var(--shadow-lg)] lg:bottom-4"
              : "absolute inset-x-0 bottom-full z-10 mb-1 shadow-[var(--shadow-md)]",
          )}
          // The words being written in a shape stay open while a tool is tapped.
          onMouseDown={(e) => e.preventDefault()}
          dir="rtl" role="toolbar" aria-label="כלי ציור">
          {layer && (
            <button type="button" className="hit flex h-8 items-center gap-1 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-fg" onClick={finish}>
              <Check className="h-4 w-4" /> סיום
            </button>
          )}
          {TOOLS.map((x) => (
            <button key={x.t} type="button" className={iconBtn(tool === x.t)} onClick={() => (setTool(x.t), setSel(null), setWriting(null))} aria-label={x.label} title={x.label} aria-pressed={tool === x.t}>
              {x.icon}
            </button>
          ))}
          <span className="mx-1 h-6 w-px bg-border" />
          {DRAW_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setColor(c);
                if (sel !== null) save(shapes.map((s, i) => (i === sel ? { ...s, c } : s)));
              }}
              className={cn("hit h-6 w-6 rounded-full ring-offset-2 ring-offset-elevated", color === c && "ring-2 ring-fg")}
              style={{ background: c === "ink" ? "var(--paper-ink, var(--fg))" : c }}
              aria-label={c === "ink" ? "צבע דיו" : `צבע ${c}`}
              aria-pressed={color === c}
            />
          ))}
          <button
            type="button"
            className={cn("hit rounded-lg px-2 py-1 text-xs font-medium", fill ? "bg-primary-soft text-primary" : "hover:bg-subtle")}
            onClick={() => {
              setFill(!fill);
              if (sel !== null) save(shapes.map((s, i) => (i === sel && ["rect", "ellipse", "tri"].includes(s.t) ? { ...s, f: !fill } : s)));
            }}
            aria-pressed={fill}
          >
            מילוי
          </button>
          <span className="flex-1" />
          {sel !== null && isClosed(shapes[sel]) && (
            <button type="button" className="hit flex items-center gap-1 rounded-lg bg-primary-soft px-2 py-1 text-xs font-medium text-primary" onClick={() => write(sel)}>
              <PenLine className="h-4 w-4" /> כתיבה בצורה
            </button>
          )}
          {sel !== null && shapes[sel]?.t === "text" && (
            <button type="button" className="hit flex items-center gap-1 rounded-lg bg-primary-soft px-2 py-1 text-xs font-medium text-primary" onClick={() => editLabel(sel)}>
              <PenLine className="h-4 w-4" /> עריכת הטקסט
            </button>
          )}
          {sel !== null && shapes[sel]?.s && (
            <>
              <button type="button" className={iconBtn(false)} onClick={() => resize(1.25)} disabled={(shapes[sel].fs ?? 1) >= 4} aria-label="הגדלת הטקסט" title="הגדלת הטקסט">
                <AArrowUp className="h-5 w-5" />
              </button>
              <button type="button" className={iconBtn(false)} onClick={() => resize(0.8)} disabled={(shapes[sel].fs ?? 1) <= 0.5} aria-label="הקטנת הטקסט" title="הקטנת הטקסט">
                <AArrowDown className="h-5 w-5" />
              </button>
            </>
          )}
          {sel !== null && (
            <button type="button" className={iconBtn(false)} onClick={() => removeShape(sel)} aria-label="מחיקת הצורה" title="מחיקת הצורה">
              <Trash2 className="h-4 w-4 text-danger" />
            </button>
          )}
          <button type="button" className={iconBtn(false)} onClick={takeBack} disabled={!canUndo} aria-label={layer ? "ביטול השינוי האחרון" : "ביטול הצורה האחרונה"} title={layer ? "ביטול השינוי האחרון" : "ביטול הצורה האחרונה"}>
            <Undo2 className="h-4 w-4" />
          </button>
          {setH && (
            <>
          <button type="button" className="hit rounded-lg px-2 py-1 text-xs hover:bg-subtle disabled:opacity-40" onClick={() => setH(Math.min(900, h + 120))} disabled={h >= 900}>
            הגדלה
          </button>
          <button type="button" className="hit rounded-lg px-2 py-1 text-xs hover:bg-subtle disabled:opacity-40" onClick={() => setH(Math.min(h, Math.max(minH, h - 120)))} disabled={h <= minH}>
            הקטנה
          </button>
            </>
          )}
          <button type="button" className="hit rounded-lg px-2 py-1 text-xs text-danger hover:bg-danger-soft" onClick={() => confirm(layer ? "למחוק את כל הצורות מהדף?" : "למחוק את כל הציור?") && remove()} disabled={!shapes.length && layer}>
            {layer ? "מחיקת הכול" : "מחיקת הציור"}
          </button>
        </div>
  );
  return (
    <>
      {layer ? tools && createPortal(tools, document.body) : tools}
      {/* The height is rounded up to whole lines, so the writing after it stays on the lines of the paper. */}
      <div
        className={cn("rounded-lg", layer ? "absolute inset-x-0 top-0" : "relative", (active || outlined) && "outline-1 outline-dashed outline-primary/50 print:outline-none")}
        style={layer ? undefined : { minHeight: `round(up, ${(shownH / W) * 100}cqw, var(--lh))` }}
      >
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${shownH}`}
        className={cn("block w-full select-none", active && tool !== "select" && "cursor-crosshair", active && !layer && "touch-none", editable && !active && !layer && "cursor-pointer", layer && (active ? "pointer-events-auto" : "pointer-events-none"))}
        // Over the page, two fingers scroll it, and with the select tool one finger does too (outside the shapes).
        style={layer && active ? { touchAction: tool === "select" ? "pan-y pinch-zoom" : "pinch-zoom" } : undefined}
        role="img"
        aria-label={`ציור עם ${shapes.length} צורות${shapes.some((s) => s.s) ? `: ${shapes.map((s) => s.s).filter(Boolean).join(", ")}` : ""}`}
        onClick={start}
        onPointerDown={down}
        onPointerMove={moveP}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {shapes.map((s, i) => (
          <ShapeSvg key={i} s={s} selected={sel === i} />
        ))}
        {/* When the tools are closed, the page under the shapes works as usual; PageShapes finds the taps on their lines. */}
        {layer && editable && !active && shapes.map((s, i) => <ShapeGrip key={i} s={s} />)}
        {layer && active && tool === "select" && shapes.map((s, i) => <rect key={i} x={box(s).x - 10} y={box(s).y - 10} width={box(s).w + 20} height={box(s).h + 20} fill="transparent" className="cursor-move" style={{ touchAction: "none" }} />)}
        {draft && <ShapeSvg s={draft} />}
        {!layer && editable && !shapes.length && !draft && (
          <text x={W / 2} y={h / 2} textAnchor="middle" fill="#94a3b8" fontSize={20}>
            בחרו צורה וצבע, וגררו כאן כדי לצייר
          </text>
        )}
      </svg>
      {shapes.map((s, i) =>
        isClosed(s) ? (
          <ShapeText key={i} s={s} editing={active && writing === i} onChange={(v) => save(shapes.map((q, k) => (k === i ? { ...q, s: v } : q)), `write${i}`)} onDone={() => setWriting((w) => (w === i ? null : w))} />
        ) : null,
      )}
      {active && !layer && shapes.some(isClosed) && writing === null && (
        <p className="pointer-events-none absolute inset-x-0 bottom-1 text-center text-xs leading-normal opacity-60 print:hidden">{tool === "select" ? "לחיצה בוחרת צורה, ולחיצה נוספת כותבת בתוכה" : "לחיצה על צורה כותבת בתוכה"}</p>
      )}
      </div>
    </>
  );
}

/** The line of a shape (or the words of a label), a little wider than it looks. Not seen, and used only to find what was tapped. */
function ShapeGrip({ s }: { s: Shape }) {
  const b = box(s);
  return (
    <g data-grip="" opacity={0}>
      {s.t === "text" ? <rect data-inside="" x={b.x} y={b.y} width={b.w} height={b.h} /> : <ShapeSvg s={{ ...s, f: false, w: 16 }} />}
    </g>
  );
}

/** True when the point is on a written letter. */
function onText(x: number, y: number) {
  const at = document.caretRangeFromPoint?.(x, y);
  const node = at?.startContainer;
  if (!at || node?.nodeType !== globalThis.Node.TEXT_NODE) return false;
  const around = document.createRange();
  around.setStart(node, Math.max(0, at.startOffset - 1));
  around.setEnd(node, Math.min(node.textContent?.length ?? 0, at.startOffset + 1));
  return [...around.getClientRects()].some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
}

/** A drawing block of its own, between the lines. */
function DrawingView({ node, updateAttributes, deleteNode, editor, selected }: NodeViewProps) {
  const shapes = (node.attrs.shapes as Shape[]) ?? [];
  // Being edited: tools and a thin frame are shown. Otherwise only the shapes, straight on the paper.
  const [open, setOpen] = useState(() => !shapes.length);
  const root = useRef<HTMLDivElement>(null);
  const save = (next: Shape[]) => updateAttributes({ shapes: next });
  return (
    <NodeViewWrapper ref={root} className="nb-drawing relative [container-type:inline-size]" contentEditable={false} data-drag-handle="">
      <Board
        root={root}
        shapes={shapes}
        save={save}
        undo={() => save(shapes.slice(0, -1))}
        canUndo={shapes.length > 0}
        h={(node.attrs.h as number) ?? 400}
        setH={(h) => updateAttributes({ h })}
        remove={deleteNode}
        editable={editor.isEditable}
        open={open}
        setOpen={setOpen}
        outlined={selected || (editor.isEditable && !shapes.length)}
      />
    </NodeViewWrapper>
  );
}

/** Shapes drawn straight on the notebook page, over its text. The page grows so that every shape stays on it. */
export function PageShapes({ initial, onChange, open, setOpen, readOnly, children }: { readOnly?: boolean; initial: Shape[]; onChange: (shapes: Shape[]) => void; open: boolean; setOpen: (v: boolean) => void; children: React.ReactNode }) {
  const [shapes, setShapes] = useState(initial);
  const [past, setPast] = useState<Shape[][]>([]);
  const last = useRef<string | undefined>(undefined);
  const wrap = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  const put = (next: Shape[]) => {
    setShapes(next);
    onChange(next);
  };
  const save = (next: Shape[], step?: string) => {
    if (!step || step !== last.current) setPast((p) => [...p.slice(-49), shapes]);
    last.current = step;
    put(next);
  };
  const undo = () => {
    if (!past.length) return;
    last.current = undefined;
    put(past[past.length - 1]);
    setPast(past.slice(0, -1));
  };
  const bottom = shapes.length ? Math.max(...shapes.map((s) => box(s).y + box(s).h)) + 12 : 0;
  const tapped = useRef<number | null>(null);
  /** A tap on the line of a shape opens it, unless there is text there: then it's a tap on the text. */
  const find = (e: React.MouseEvent) => {
    if (readOnly || open || !root.current || !window.getSelection()?.isCollapsed) return;
    const grips = [...root.current.querySelectorAll("[data-grip]")];
    const k = grips.map((g) =>
      [...g.querySelectorAll<SVGGeometryElement>("rect,ellipse,polygon,line,polyline")].some((el) => {
        const m = el.getScreenCTM();
        if (!m) return false;
        const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
        return el.hasAttribute("data-inside") ? el.isPointInFill(p) : el.isPointInStroke(p);
      }),
    ).lastIndexOf(true);
    if (k < 0 || onText(e.clientX, e.clientY)) return;
    e.stopPropagation();
    tapped.current = k;
    (document.activeElement as HTMLElement | null)?.blur();
    setOpen(true);
  };
  const h = size.w ? Math.max(bottom, (size.h / size.w) * W) : 0;
  return (
    <div ref={wrap} className="relative" onClickCapture={find} style={bottom && size.w ? { minHeight: `round(up, ${(bottom / W) * size.w}px, var(--lh))` } : undefined}>
      {children}
      {h > 0 && (open || shapes.length > 0) && (
        <div ref={root} className="nb-page-shapes pointer-events-none absolute inset-0 [container-type:inline-size]">
          <Board layer tapped={tapped} root={root} shapes={shapes} save={save} undo={undo} canUndo={past.length > 0} h={h} remove={() => save([])} editable={!readOnly} open={open} setOpen={setOpen} />
        </div>
      )}
    </div>
  );
}

/** A drawing block inside a notebook page: shapes, lines, arrows, free drawing and labels. */
export const Drawing = Node.create({
  name: "drawing",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      shapes: {
        default: [],
        parseHTML: (el) => {
          try {
            const v = JSON.parse(el.getAttribute("data-drawing") || "[]");
            return Array.isArray(v) ? v.slice(0, 500) : [];
          } catch {
            return [];
          }
        },
        renderHTML: (a) => ({ "data-drawing": JSON.stringify(a.shapes ?? []) }),
      },
      h: {
        default: 400,
        parseHTML: (el) => Math.min(900, Math.max(160, Number(el.getAttribute("data-h")) || 400)),
        renderHTML: (a) => ({ "data-h": String(a.h) }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'figure[data-drawing]:not([data-layer="page"])' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["figure", mergeAttributes(HTMLAttributes, { class: "nb-drawing" })];
  },
  addNodeView() {
    return ReactNodeViewRenderer(DrawingView);
  },
});
