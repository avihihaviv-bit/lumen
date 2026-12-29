import { describe, expect, it } from "vitest";
import { BUILTIN_LESSONS, builtinLesson } from "@/lib/lessons/builtin";
import { baseLessonId, normalizeSlide, sanitizeLesson, sanitizePractice, sanitizeTest, slideProblems, type Slide } from "@/lib/lessons/types";
import { languageRuns, speakableText } from "@/lib/speech";

describe("built-in lessons", () => {
  it("every slide renders and every answer key is valid", () => {
    expect(BUILTIN_LESSONS.length).toBeGreaterThanOrEqual(5);
    expect(BUILTIN_LESSONS.some((l) => l.id === "kayin-hevel")).toBe(true);
    expect(BUILTIN_LESSONS.some((l) => l.id === "milot-kishur")).toBe(true);
    for (const l of BUILTIN_LESSONS) {
      for (const s of l.slides) expect(slideProblems(s), `${l.id}: ${String(s.title ?? s.question)}`).toEqual([]);
      if (l.exam) expect(sanitizeTest(l)?.slides.length, l.id).toBe(l.slides.length);
      else if (l.practice) expect(sanitizePractice(l)?.slides.length, l.id).toBe(l.slides.length);
      else expect(sanitizeLesson(l)?.slides.length, l.id).toBe(l.slides.length);
    }
  });
  it("every presentation has a test, and every test is graded only (mcq / fill, no hints)", () => {
    const decks = BUILTIN_LESSONS.filter((l) => !l.exam && !l.practice);
    for (const d of decks) {
      const t = builtinLesson(`${d.id}-test`);
      expect(t, `test for ${d.id}`).toBeTruthy();
      expect(t!.exam).toBe(true);
      expect(baseLessonId(t!.id)).toBe(d.id);
      const graded = t!.slides.filter((s) => s.type === "mcq" || s.type === "fill");
      expect(graded.length).toBeGreaterThanOrEqual(8);
      expect(t!.slides.some((s) => ["match", "flashcards"].includes(s.type))).toBe(false);
      expect(graded.some((s) => "hint" in s)).toBe(false);
    }
  });
  it("every math deck also has a practice sheet of its own", () => {
    for (const d of BUILTIN_LESSONS.filter((l) => l.id.startsWith("algebra-") && !l.exam && !l.practice)) {
      const p = builtinLesson(`${d.id}-practice`);
      expect(p?.practice, d.id).toBe(true);
      expect(baseLessonId(p!.id)).toBe(d.id);
      const n = p!.slides.reduce((k, s) => k + (s.type === "mcq" ? 1 : s.type === "fill" ? (s.items as unknown[]).length : 0), 0);
      expect(n, d.id).toBeGreaterThanOrEqual(20);
    }
  });
  it("the connectives deck and test cover every relation the student listed", () => {
    const words = ["כדי ש", "למען", "בשביל", "משום ש", "לכן", "בעקבות זאת", "אבל", "אולם", "לעומת זאת", "למרות זאת", "אף על פי ש", "על אף", "בנוסף", "כמו כן", "יתר על כן", "כאשר", "לאחר מכן", "לפני ש", "אם", "בתנאי ש", "אילו", "בדומה ל", "כפי ש", "לעומת"];
    const deck = JSON.stringify(builtinLesson("milot-kishur"));
    for (const w of words) expect(deck, w).toContain(w);
    const test = JSON.stringify(builtinLesson("milot-kishur-test"));
    for (const r of ["תכלית", "סיבה", "תוצאה", "ניגוד", "ויתור", "הוספה", "זמן", "תנאי", "השוואה"]) expect(test, r).toContain(`"${r}"`);
  });
  it("conditionals teaches usually/always as a zero-conditional clue and practises it", () => {
    const l = BUILTIN_LESSONS.find((x) => x.id === "conditionals")!;
    const zero = l.slides.find((s) => s.kicker === "Zero Conditional")!;
    expect(JSON.stringify(zero)).toMatch(/usually/);
    const q = l.slides.find((s) => s.type === "mcq" && String(s.question).includes("usually"))!;
    expect((q.options as string[])[q.answer as number]).toBe("סוג 0");
  });
});

describe("AI lesson fields", () => {
  it("moves tip/example onto fields the deck shows", () => {
    const c = normalizeSlide({ type: "concept", title: "x", tip: "טיפ", example: { en: "I go", he: "אני הולך" } } as Slide);
    expect(c.note).toBe("טיפ");
    expect(c.points).toEqual(["[[I go]] — אני הולך"]);
    expect(c.tip).toBeUndefined();
    const st = normalizeSlide({ type: "steps", title: "s", steps: [{ text: "צעד", example: "She goes" }] } as Slide);
    expect((st.steps as { text: string }[])[0].text).toBe("צעד [[She goes]]");
  });
});

describe("read aloud", () => {
  it("splits Hebrew and English so each gets its own voice", () => {
    const runs = languageRuns(speakableText("**כלל:** If it rains, we stay home. זה תנאי 0"));
    expect(runs.map((r) => r.lang)).toEqual(["he-IL", "en-US", "he-IL"]);
    expect(runs[1].text).toContain("If it rains");
  });
});
