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
    expect(autoGrade({ type: "numeric", answer: "1200" }, "1,200")).toBe(true);
    // A comma can be a decimal point, but never disappears: 1,2 isn't 12.
    expect(parseNumber("1,2")).toBe(1.2);
    expect(parseNumber("1 1/2")).toBe(1.5);
    expect(parseNumber("x = -3")).toBe(-3);
    expect(parseNumber("12 ס\"מ")).toBe(12);
    expect(parseNumber("50%")).toBe(50);
    expect(parseNumber("3 + 4")).toBeNull();
    expect(autoGrade({ type: "numeric", answer: "250" }, "251")).toBe(false);
    expect(autoGrade({ type: "numeric", answer: "3.14159" }, "3.14")).toBe(true);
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
