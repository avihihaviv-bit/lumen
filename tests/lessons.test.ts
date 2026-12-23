import { describe, expect, it } from "vitest";
import { BUILTIN_LESSONS } from "@/lib/lessons/builtin";
import { normalizeSlide, sanitizeLesson, slideProblems, type Slide } from "@/lib/lessons/types";
import { languageRuns, speakableText } from "@/lib/speech";

describe("built-in lessons", () => {
  it("every slide renders and every answer key is valid", () => {
    expect(BUILTIN_LESSONS.length).toBeGreaterThanOrEqual(5);
    expect(BUILTIN_LESSONS.some((l) => l.id === "kayin-hevel")).toBe(true);
    for (const l of BUILTIN_LESSONS) {
      for (const s of l.slides) expect(slideProblems(s), `${l.id}: ${String(s.title ?? s.question)}`).toEqual([]);
      expect(sanitizeLesson(l)?.slides.length).toBe(l.slides.length);
    }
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
