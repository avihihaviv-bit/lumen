import { describe, it, expect } from "vitest";
import { applyEvent, emptyMastery, retention, teachingStep, nextDifficulty, computeLevel } from "@/lib/domain/mastery";

const t = (d: number) => new Date(Date.UTC(2026, 0, 1 + d));

describe("mastery", () => {
  it("rises with correct answers and records level", () => {
    let m = emptyMastery();
    for (let i = 0; i < 4; i++) m = applyEvent(m, { score: 1, level: "apply", at: t(i) });
    expect(m.level).toBe("apply");
    expect(m.understanding).toBeGreaterThan(60);
    expect(m.failStreak).toBe(0);
  });
  it("tracks fail streaks, mistakes and lowers stability", () => {
    let m = applyEvent(emptyMastery(), { score: 1, level: "understand", at: t(0) });
    const s0 = m.stabilityDays;
    m = applyEvent(m, { score: 0, level: "understand", mistakeType: "calculation", at: t(1) });
    m = applyEvent(m, { score: 0, level: "understand", mistakeType: "calculation", at: t(2) });
    expect(m.failStreak).toBe(2);
    expect(m.mistakes.calculation).toBe(2);
    expect(m.stabilityDays).toBeLessThan(s0);
    expect(teachingStep(m)).toBe("simpler_example");
  });
  it("forgetting curve decays over time", () => {
    const m = applyEvent(emptyMastery(), { score: 1, level: "recall", at: t(0) });
    expect(retention(m, t(0))).toBeCloseTo(1);
    expect(retention(m, t(10))).toBeLessThan(retention(m, t(1)));
  });
  it("level requires ≥2 attempts at ≥70%", () => {
    expect(computeLevel({ transfer: { attempts: 1, correct: 1 } })).toBe("none");
    expect(computeLevel({ recall: { attempts: 3, correct: 3 }, apply: { attempts: 2, correct: 1 } })).toBe("recall");
  });
  it("adaptive difficulty steps up after two correct and down after two wrong", () => {
    expect(nextDifficulty("medium", [true, true])).toBe("hard");
    expect(nextDifficulty("medium", [false, false])).toBe("easy");
    expect(nextDifficulty("medium", [true, false])).toBe("medium");
    expect(nextDifficulty("exam", [true, true])).toBe("exam");
  });
});
