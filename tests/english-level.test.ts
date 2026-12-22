import { describe, it, expect } from "vitest";
import { PLACEMENT, computeLevel, scorePlacement } from "@/lib/domain/english-level";

describe("English level", () => {
  it("every level-check question has a valid answer and unique options", () => {
    for (const q of PLACEMENT) {
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(q.options.length);
      expect(new Set(q.options).size).toBe(q.options.length);
    }
    expect(PLACEMENT).toHaveLength(12);
  });
  it("scores the level check by weight", () => {
    expect(scorePlacement(PLACEMENT.map((q) => q.answer))).toMatchObject({ pct: 100, level: "advanced" });
    expect(scorePlacement(PLACEMENT.map(() => -1))).toMatchObject({ pct: 0, level: "beginner" });
    const easyOnly = scorePlacement(PLACEMENT.map((q) => (q.weight === 1 ? q.answer : -1)));
    expect(easyOnly.pct).toBe(17);
  });
  it("uses the newest result per topic and suggests an untested or weakest topic", () => {
    const old = new Date("2026-01-01"), now = new Date("2026-02-01");
    const r = computeLevel([
      { at: old, source: "placement", byTopic: { "english-v3": 30, "simple-tenses": 90, conditionals: 60, "argumentative-essay": 50 } },
      { at: now, source: "lesson", byTopic: { "english-v3": 95 } },
    ]);
    expect(r.topics.find((t) => t.id === "english-v3")!.score).toBe(95);
    expect(r.weakest!.id).toBe("argumentative-essay");
    expect(r.level).toBe("intermediate");
    expect(computeLevel([]).level).toBeNull();
  });
});
