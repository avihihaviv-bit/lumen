import { describe, expect, it } from "vitest";
import { NOTEBOOK_COLORS, NOTEBOOK_COLOR_KEYS, NOTEBOOK_STICKERS, coverOf } from "@/lib/notebooks";
import { SUBJECT_COLORS } from "@/lib/colors";
import { fitFont, textArea } from "@/lib/shape-text";

describe("notebooks", () => {
  it("unknown cover colors fall back to the default", () => {
    expect(coverOf("nope")).toEqual(NOTEBOOK_COLORS.indigo);
    expect(coverOf("green")).toEqual(NOTEBOOK_COLORS.green);
  });
  it("every subject color can be a cover color (a notebook can take its subject's color)", () => {
    for (const k of Object.keys(SUBJECT_COLORS)) expect(NOTEBOOK_COLOR_KEYS).toContain(k);
  });
  it("'no sticker' is an option", () => {
    expect(NOTEBOOK_STICKERS[0]).toBe("");
  });
});

import { escapeHtml, contentToText, isHtml, markdownToHtml, plainToHtml, toEditorHtml, joinLayer, splitLayer } from "@/lib/notebook-content";
describe("notebook content", () => {
  it("old plain-text pages open in the editor as paragraphs, escaped", () => {
    expect(isHtml("שלום\nעולם")).toBe(false);
    expect(toEditorHtml("a < b\n\nשורה")).toBe("<p>a &lt; b</p><p></p><p>שורה</p>");
    expect(toEditorHtml("<p>כבר HTML</p>")).toBe("<p>כבר HTML</p>");
    expect(plainToHtml("   ")).toBe("");
  });
  it("turns a summary into notebook HTML with headings, lists and tables", () => {
    const md = "## חוק ניוטון השני\n\n**כוח** שווה מסה כפול *תאוצה*:\n\n- F = m·a\n- יחידות: [ניוטון](https://x.y)\n\n| גודל | יחידה |\n|---|---|\n| כוח | N |\n\n1. ראשון\n2. שני\n\n> שימו לב <script>";
    expect(markdownToHtml(md)).toBe(
      "<h2>חוק ניוטון השני</h2><p><strong>כוח</strong> שווה מסה כפול <em>תאוצה</em>:</p><ul><li><p>F = m·a</p></li><li><p>יחידות: ניוטון</p></li></ul>" +
        "<table><tbody><tr><th><p>גודל</p></th><th><p>יחידה</p></th></tr><tr><td><p>כוח</p></td><td><p>N</p></td></tr></tbody></table>" +
        "<ol><li><p>ראשון</p></li><li><p>שני</p></li></ol><blockquote><p>שימו לב &lt;script&gt;</p></blockquote>",
    );
  });
  it("keeps math like 2*3*4", () => {
    expect(markdownToHtml("2*3*4 = 24")).toBe("<p>2*3*4 = 24</p>");
  });
  it("reads a page as text for the tutor and search", () => {
    const html = '<h2>כותרת</h2><p>a &amp; b</p><ul><li><p>אחד</p></li></ul><table><tbody><tr><th><p>x</p></th><th><p>y</p></th></tr></tbody></table><figure data-drawing="[]"><svg></svg></figure>';
    expect(contentToText(html)).toBe("כותרת\na & b\n\n• אחד\nx | y\n\n[ציור]");
    expect(contentToText("טקסט רגיל ")).toBe("טקסט רגיל");
    const words = escapeHtml(JSON.stringify([{ t: "rect", s: "a < b\nשלום" }, { t: "line" }, { t: "text", s: 'צה"ל' }]));
    expect(contentToText(`<p>x</p><figure data-drawing="${words}" data-h="400"></figure>`)).toBe('x\n\n[ציור: a < b שלום, צה"ל]');
  });
});

describe("notebook content with attachments", () => {
  it("reads images and files as markers for the tutor", () => {
    const html = '<p>לפני</p><img src="/notebook-files/11111111-1111-1111-1111-111111111111" class="nb-img"><div data-file="" data-url="/notebook-files/x">דף עבודה.pdf</div>';
    expect(contentToText(html)).toBe("לפני\n\n[תמונה]\n\n[קובץ: דף עבודה.pdf]");
    expect(isHtml('<img src="/notebook-files/1">')).toBe(true);
  });
});

describe("text inside shapes", () => {
  it("shrinks the font as the text grows, and stays inside the shape", () => {
    const b = { x: 100, y: 50, w: 200, h: 120 };
    for (const t of ["rect", "ellipse", "tri"] as const) {
      const a = textArea(t, b);
      expect(a.x).toBeGreaterThanOrEqual(b.x);
      expect(a.y).toBeGreaterThanOrEqual(b.y);
      expect(a.x + a.w).toBeLessThanOrEqual(b.x + b.w);
      expect(a.y + a.h).toBeLessThanOrEqual(b.y + b.h);
    }
    const a = textArea("rect", b);
    expect(fitFont("כן", a)).toBe(30);
    const long = fitFont("משפט ארוך יותר שצריך להיכנס לתוך הצורה כולו", a);
    expect(long).toBeLessThan(30);
    expect(long).toBeGreaterThanOrEqual(10);
    expect(fitFont("מילה ".repeat(60), a)).toBe(10);
  });
});

describe("shapes drawn straight on the page", () => {
  const shapes = [{ t: "rect", x1: 1, y1: 2, x2: 3, y2: 4, c: "ink", s: 'צה"ל <b> & "x"' }];
  it("are kept with the text and read back as they were", () => {
    const saved = joinLayer("<p>שלום</p>", shapes);
    expect(splitLayer(saved)).toEqual({ html: "<p>שלום</p>", shapes });
    expect(contentToText(saved)).toBe('שלום\n\n[ציור: צה"ל <b> & "x"]');
  });
  it("a page with shapes only, without shapes, and text added after them", () => {
    expect(splitLayer(joinLayer("", shapes)).html).toBe("<p></p>");
    expect(joinLayer("<p>a</p>", [])).toBe("<p>a</p>");
    expect(splitLayer(joinLayer("<p>a</p>", shapes) + "<p>b</p>")).toEqual({ html: "<p>a</p><p>b</p>", shapes });
    const block = '<figure data-drawing="[]" data-h="400"></figure>';
    expect(splitLayer(joinLayer(block, shapes)).html).toBe(block);
  });
});

describe("powers in a page", () => {
  it("reach the AI as powers, not as plain digits", async () => {
    const { contentToText } = await import("@/lib/notebook-content");
    expect(contentToText("<p>x<sup>2</sup>+a<sub>1</sub>=y<sup>n</sup>+2<sup>x+1</sup></p>")).toBe("x²+a₁=y^n+2^(x+1)");
  });
});
