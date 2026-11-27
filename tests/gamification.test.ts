import { describe, it, expect } from "vitest";
import { computeStreak, levelFromXp, xpForLevel } from "@/lib/domain/gamification";
import { autoGrade, guessMistake, parseNumber } from "@/lib/domain/grading";

describe("levels", () => {
  it("level thresholds", () => {
    expect(levelFromXp(0).level).toBe(1);
    expect(levelFromXp(99).level).toBe(1);
    expect(levelFromXp(100).level).toBe(2);
    expect(levelFromXp(xpForLevel(5)).level).toBe(5);
  });
});

describe("streak", () => {
  it("counts consecutive days and forgives one gap per week", () => {
    const s = new Set(["2026-03-01", "2026-03-02", "2026-03-04", "2026-03-05"]);
    const r = computeStreak(s, "2026-03-05");
    expect(r.current).toBe(4);
    expect(r.graceUsed).toBe(true);
  });
  it("today not active yet does not break streak", () => {
    expect(computeStreak(new Set(["2026-03-03", "2026-03-04"]), "2026-03-05").current).toBe(2);
  });
  it("two-day gap breaks the streak", () => {
    expect(computeStreak(new Set(["2026-03-01", "2026-03-04"]), "2026-03-04").current).toBe(1);
  });
});

describe("grading", () => {
  it("numeric tolerance and fractions", () => {
    expect(parseNumber("3/4")).toBe(0.75);
    expect(autoGrade({ type: "numeric", answer: "0.75" }, "3/4")).toBe(true);
    expect(autoGrade({ type: "numeric", answer: "12" }, "1,2")).toBe(true);
    expect(autoGrade({ type: "numeric", answer: "12" }, "13")).toBe(false);
    expect(autoGrade({ type: "mcq", answer: "2" }, "2")).toBe(true);
    expect(autoGrade({ type: "open", answer: "x" }, "y")).toBeNull();
  });
  it("mistake heuristics", () => {
    expect(guessMistake({ type: "numeric", answer: "5" }, "-5", 30, 30)).toBe("careless");
    expect(guessMistake({ type: "numeric", answer: "5" }, "50", 30, 30)).toBe("calculation");
    expect(guessMistake({ type: "mcq", answer: "1" }, null, 100, 30)).toBe("time");
  });
});
