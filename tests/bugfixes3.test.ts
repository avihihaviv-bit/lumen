import { describe, expect, it } from "vitest";
import { generatePlan, hrefFor, type PlannerInput } from "@/lib/domain/planner";
import { previewIntervals, schedule } from "@/lib/domain/srs";
import { parseAnswer } from "@/lib/smart/math";

const base: PlannerInput = { today: "2026-12-30", budgetMinutes: 60, topics: [], exams: [], tasks: [], dueCardsTotal: 0, now: new Date("2026-12-30T10:00:00Z") };
const task = (id: string, dueDate: string | null, estimatedMinutes = 30) => ({ id, title: id, dueDate, priority: 2, estimatedMinutes, size: "medium" as const });

describe("planner", () => {
  it("shows homework due today or late also on a day off, and nothing that can wait", () => {
    const out = generatePlan({ ...base, budgetMinutes: 0, tasks: [task("late", "2026-12-28"), task("today", "2026-12-30"), task("tomorrow", "2026-12-31")] });
    expect(out.items.map((i) => i.taskId)).toEqual(["late", "today"]);
    expect(out.summary).toContain("יום מנוחה");
  });
  it("keeps what is due today when the time is already full", () => {
    const out = generatePlan({ ...base, budgetMinutes: 30, dueCardsTotal: 60, tasks: [task("late", "2026-12-20"), task("today", "2026-12-30")] });
    expect(out.items.some((i) => i.taskId === "today")).toBe(true);
    expect(out.summary).not.toMatch(/תוכנית של (\d+) דקות מתוך/);
  });
  it("an exam simulation opens with the exam's own topics", () => {
    const out = generatePlan({ ...base, exams: [{ id: "e", title: "מבחן", date: "2026-12-31", subjectId: "s1", topicIds: ["t1", "t2"] }] });
    expect(out.items.find((i) => i.kind === "exam_prep")?.href).toBe("/practice/new?mode=exam&subject=s1&topics=t1,t2");
  });
  it("links have no empty parameters", () => {
    for (const k of ["practice", "blurting", "feynman", "recall", "learn"] as const) expect(hrefFor(k, "cornell")).not.toMatch(/\?&|\?$|&&/);
  });
});

it("a new card that was forgotten previews the same gaps the server will use", () => {
  const card = { state: "new" as const, intervalDays: 0, ease: 2.5, reps: 0, lapses: 0 };
  const again = schedule(card, 1);
  expect(again.state).toBe("learning");
  expect(previewIntervals(again)[4]).toBeCloseTo(4, 3);
});

it("parseAnswer reads units and x = fraction", () => {
  expect(parseAnswer("12 ש״ח")).toBe(12);
  expect(parseAnswer('20 מ"ר')).toBe(20);
  expect(parseAnswer("x = 5/2")).toBe(2.5);
  expect(parseAnswer("1 1/2 ס״מ")).toBe(1.5);
  expect(parseAnswer("-3.5%")).toBe(-3.5);
  expect(parseAnswer("5 cm²")).toBe(5);
  expect(parseAnswer("5 או 6")).toBeNull();
  expect(parseAnswer("שלום")).toBeNull();
  expect(parseAnswer("1/0")).toBeNull();
});
