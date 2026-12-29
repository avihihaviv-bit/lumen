import { describe, it, expect } from "vitest";
import { lessonSheet, renderPracticePage, renderSheetPage } from "@/lib/lessons/sheet";
import { builtinLesson } from "@/lib/lessons/builtin";
import english from "@/lib/lessons/english.json";
import hebrew from "@/lib/lessons/hebrew.json";
import tanakh from "@/lib/lessons/tanakh.json";
import physics from "@/lib/lessons/physics.json";
import math from "@/lib/lessons/math.json";

const decks = [english, hebrew, tanakh, physics, math].flatMap((f) => (f as { lessons: { id: string; exam?: boolean; practice?: boolean }[] }).lessons).filter((l) => !l.exam && !l.practice);

describe("tips and mistakes sheet", () => {
  it.each(decks.map((d) => d.id))("%s has test tips and common mistakes", (id) => {
    const sh = lessonSheet(builtinLesson(id)!);
    expect(sh.tips.flatMap((t) => t.points).length).toBeGreaterThanOrEqual(4);
    expect(sh.mistakes.length).toBeGreaterThanOrEqual(4);
    for (const m of sh.mistakes) expect(m.wrong && m.right).toBeTruthy();
  });

  it("escapes text and keeps the deck's marks", () => {
    const html = renderSheetPage(
      lessonSheet({ id: "x", title: "<b>t</b>", slides: [{ type: "concept", kicker: "טיפים", title: "x", points: ["**חשוב** <script>alert(1)</script> [[F = m·a]]"] }] }),
    );
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("<b>חשוב</b>");
    expect(html).toContain('<span dir="ltr" class="ltr">F = m·a</span>');
  });

  it("prints a practice sheet with every answer at the end, and draws fractions and roots", () => {
    const l = builtinLesson("algebra-fractions-practice")!;
    const html = renderPracticePage(l);
    const n = l.slides.reduce((k, s) => k + (s.type === "mcq" ? 1 : s.type === "fill" ? (s.items as unknown[]).length : 0), 0);
    expect(html).toContain(`${n} תרגילים`);
    expect(html.split('<p><b>').length - 1).toBe(n);
    expect(html).toContain('class="fr"');
    expect(renderPracticePage(builtinLesson("algebra-radical-practice")!)).toContain('class="rt"');
    expect(html.slice(html.indexOf("<body>"))).not.toMatch(/\{\{|\}\}|\[\[/);
  });

  it("says so when a deck has no tips", () => {
    expect(renderSheetPage(lessonSheet({ id: "x", title: "t", slides: [{ type: "title", title: "t" }] }))).toContain("עוד אין דף טיפים");
  });
});
