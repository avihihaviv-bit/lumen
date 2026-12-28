/** Writing inside shapes: where the text goes and how big it is. Units are those of the drawing (800 wide). */
export type Box = { x: number; y: number; w: number; h: number };

export const SHAPE_TEXT_MAX = 300;
export const LINE = 1.25;
const CHAR = 0.56; // average width of a bold letter, in font sizes

/** The part of a shape where text fits without touching its sides. */
export function textArea(t: "rect" | "ellipse" | "tri", b: Box): Box {
  if (t === "ellipse") return { x: b.x + b.w * 0.15, y: b.y + b.h * 0.15, w: b.w * 0.7, h: b.h * 0.7 };
  if (t === "tri") return { x: b.x + b.w * 0.25, y: b.y + b.h * 0.48, w: b.w * 0.5, h: b.h * 0.48 };
  const p = Math.min(10, b.w * 0.08, b.h * 0.08);
  return { x: b.x + p, y: b.y + p, w: b.w - 2 * p, h: b.h - 2 * p };
}

/** The biggest font (10 to 30) in which the text fits the area. */
export function fitFont(text: string, area: { w: number; h: number }): number {
  const longest = Math.max(1, ...text.split(/\s+/).map((w) => w.length));
  for (let f = 30; f > 10; f--) {
    const perLine = Math.floor(area.w / (f * CHAR));
    if (perLine < longest) continue;
    const lines = text.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil((l.length * 1.1) / perLine)), 0);
    if (lines * f * LINE <= area.h) return f;
  }
  return 10;
}
