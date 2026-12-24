"use client";
import { useRef, useState } from "react";
import { Node, NodeViewWrapper, ReactNodeViewRenderer, mergeAttributes, type NodeViewProps } from "@tiptap/react";
import { ArrowUpLeft, Circle, Minus, MousePointer2, Pencil, Square, Trash2, Triangle, Type, Undo2 } from "lucide-react";
import { cn } from "@/lib/cn";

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
  s?: string;
};
type Tool = Shape["t"] | "select";

const W = 800;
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

const box = (s: Shape) => {
  if (s.t === "pen" && s.pts?.length) {
    const xs = s.pts.filter((_, i) => i % 2 === 0);
    const ys = s.pts.filter((_, i) => i % 2 === 1);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }
  if (s.t === "text") return { x: s.x1, y: s.y1 - 24, w: Math.max(30, (s.s?.length ?? 1) * 13), h: 30 };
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
        <text x={s.x1} y={s.y1} style={{ fill: ink, unicodeBidi: "plaintext" }} fontSize={24} fontWeight={600} direction="rtl" textAnchor="start">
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

function DrawingView({ node, updateAttributes, deleteNode, editor, selected: nodeSelected }: NodeViewProps) {
  const shapes = (node.attrs.shapes as Shape[]) ?? [];
  const h = (node.attrs.h as number) ?? 400;
  const [tool, setTool] = useState<Tool>("rect");
  const [color, setColor] = useState(DRAW_COLORS[0]);
  const [fill, setFill] = useState(false);
  const [draft, setDraft] = useState<Shape | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [moving, setMoving] = useState<{ x: number; y: number; shapes: Shape[] } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const editable = editor.isEditable;

  const pt = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: Math.round(((e.clientX - r.left) / r.width) * W), y: Math.round(((e.clientY - r.top) / r.height) * h) };
  };
  const save = (next: Shape[]) => updateAttributes({ shapes: next });

  const down = (e: React.PointerEvent) => {
    if (!editable) return;
    e.preventDefault();
    const { x, y } = pt(e);
    if (tool === "select") {
      const k = [...shapes].map((s, i) => [s, i] as const).reverse().find(([s]) => hit(s, x, y))?.[1] ?? null;
      setSel(k);
      if (k !== null) {
        (e.target as Element).setPointerCapture?.(e.pointerId);
        setMoving({ x, y, shapes });
      }
      return;
    }
    if (tool === "text") {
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
      save(moving.shapes.map((s, i) => (i === sel ? move(s, x - moving.x, y - moving.y) : s)));
      return;
    }
    if (!draft) return;
    const { x, y } = pt(e);
    setDraft(draft.t === "pen" ? { ...draft, pts: [...(draft.pts ?? []), x, y] } : { ...draft, x2: x, y2: y });
  };
  const up = () => {
    setMoving(null);
    if (!draft) return;
    const b = box(draft);
    if (draft.t === "pen" ? (draft.pts?.length ?? 0) > 4 : b.w + b.h > 8) save([...shapes, draft]);
    setDraft(null);
  };

  const iconBtn = (active: boolean) => cn("hit grid h-8 w-8 place-items-center rounded-lg transition", active ? "bg-primary text-primary-fg" : "hover:bg-subtle");

  return (
    <NodeViewWrapper className={cn("nb-drawing my-3 overflow-hidden rounded-xl border-2 bg-white/70 dark:bg-white/5", nodeSelected ? "border-primary" : "border-dashed border-border-strong")} contentEditable={false} data-drag-handle="">
      {editable && (
        <div className="scrollbar-thin flex items-center gap-1 overflow-x-auto border-b border-border bg-elevated/90 p-1.5 text-fg sm:flex-wrap [&>*]:shrink-0" dir="rtl" role="toolbar" aria-label="כלי ציור">
          {TOOLS.map((x) => (
            <button key={x.t} type="button" className={iconBtn(tool === x.t)} onClick={() => (setTool(x.t), setSel(null))} aria-label={x.label} title={x.label} aria-pressed={tool === x.t}>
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
              style={{ background: c === "ink" ? "var(--paper-ink)" : c }}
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
          {sel !== null && (
            <button type="button" className={iconBtn(false)} onClick={() => (save(shapes.filter((_, i) => i !== sel)), setSel(null))} aria-label="מחיקת הצורה" title="מחיקת הצורה">
              <Trash2 className="h-4 w-4 text-danger" />
            </button>
          )}
          <button type="button" className={iconBtn(false)} onClick={() => save(shapes.slice(0, -1))} disabled={!shapes.length} aria-label="ביטול הצורה האחרונה" title="ביטול הצורה האחרונה">
            <Undo2 className="h-4 w-4" />
          </button>
          <button type="button" className="hit rounded-lg px-2 py-1 text-xs hover:bg-subtle" onClick={() => updateAttributes({ h: Math.min(900, h + 120) })}>
            הגדלה
          </button>
          <button type="button" className="hit rounded-lg px-2 py-1 text-xs hover:bg-subtle" onClick={() => updateAttributes({ h: Math.max(160, h - 120) })} disabled={h <= 160}>
            הקטנה
          </button>
          <button type="button" className="hit rounded-lg px-2 py-1 text-xs text-danger hover:bg-danger-soft" onClick={() => confirm("למחוק את כל הציור?") && deleteNode()}>
            מחיקת הציור
          </button>
        </div>
      )}
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${h}`}
        className={cn("block w-full select-none", editable && tool !== "select" && "cursor-crosshair", editable && "touch-none")}
        role="img"
        aria-label={`ציור עם ${shapes.length} צורות`}
        onPointerDown={down}
        onPointerMove={moveP}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {shapes.map((s, i) => (
          <ShapeSvg key={i} s={s} selected={sel === i} />
        ))}
        {draft && <ShapeSvg s={draft} />}
        {editable && !shapes.length && !draft && (
          <text x={W / 2} y={h / 2} textAnchor="middle" fill="#94a3b8" fontSize={20}>
            בחרו צורה וצבע, וגררו כאן כדי לצייר
          </text>
        )}
      </svg>
    </NodeViewWrapper>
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
    return [{ tag: "figure[data-drawing]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["figure", mergeAttributes(HTMLAttributes, { class: "nb-drawing" })];
  },
  addNodeView() {
    return ReactNodeViewRenderer(DrawingView);
  },
});
