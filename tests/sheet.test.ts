import { describe, it, expect } from "vitest";
import { lessonSheet, renderSheetPage } from "@/lib/lessons/sheet";
import { builtinLesson } from "@/lib/lessons/builtin";
import english from "@/lib/lessons/english.json";
import hebrew from "@/lib/lessons/hebrew.json";
import tanakh from "@/lib/lessons/tanakh.json";
import physics from "@/lib/lessons/physics.json";

const decks = [english, hebrew, tanakh, physics].flatMap((f) => (f as { lessons: { id: string; exam?: boolean }[] }).lessons).filter((l) => !l.exam);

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

  it("says so when a deck has no tips", () => {
    expect(renderSheetPage(lessonSheet({ id: "x", title: "t", slides: [{ type: "title", title: "t" }] }))).toContain("עוד אין דף טיפים");
  });
});
