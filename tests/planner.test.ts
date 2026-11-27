import { describe, it, expect } from "vitest";
import { generatePlan, type PlannerTopic } from "@/lib/domain/planner";

const now = new Date("2026-03-01T08:00:00Z");
const topic = (o: Partial<PlannerTopic>): PlannerTopic => ({
  id: "t", name: "נושא", subjectId: "s", subjectName: "מתמטיקה", subjectKind: "math", difficulty: 3,
  understanding: 50, attempts: 5, level: "understand", failStreak: 0, stabilityDays: 5,
  lastSuccessAt: new Date("2026-02-27T08:00:00Z"), dueCards: 0, ...o,
});

describe("planner", () => {
  it("never exceeds the time budget", () => {
    const topics = Array.from({ length: 10 }, (_, i) => topic({ id: `t${i}`, name: `נושא ${i}`, understanding: i * 5 }));
    const p = generatePlan({ today: "2026-03-01", budgetMinutes: 60, topics, exams: [], tasks: [], dueCardsTotal: 30, now });
    expect(p.items.reduce((a, i) => a + i.minutes, 0)).toBeLessThanOrEqual(60);
    expect(p.items[0].kind).toBe("review_cards");
  });
  it("prioritizes topics in an upcoming exam and explains why", () => {
    const topics = [topic({ id: "a", name: "גאומטריה", understanding: 40 }), topic({ id: "b", name: "אלגברה", understanding: 40 })];
    const p = generatePlan({
      today: "2026-03-01", budgetMinutes: 90, topics, tasks: [], dueCardsTotal: 0, now,
      exams: [{ id: "e", title: "מבחן אלגברה", date: "2026-03-08", subjectId: "s", topicIds: ["b"] }],
    });
    const first = p.items.find((i) => i.topicId);
    expect(first?.topicId).toBe("b");
    expect(first?.reasons.join(" ")).toContain("מבחן אלגברה");
  });
  it("adds an exam simulation within 3 days of an exam", () => {
    const p = generatePlan({
      today: "2026-03-01", budgetMinutes: 90, topics: [topic({})], tasks: [], dueCardsTotal: 0, now,
      exams: [{ id: "e", title: "בגרות", date: "2026-03-03", subjectId: "s", topicIds: [] }],
    });
    expect(p.items.some((i) => i.kind === "exam_prep")).toBe(true);
  });
  it("rest day only schedules a short card review", () => {
    const p = generatePlan({ today: "2026-03-01", budgetMinutes: 0, topics: [topic({})], exams: [], tasks: [], dueCardsTotal: 40, now });
    expect(p.items).toHaveLength(1);
    expect(p.items[0].minutes).toBeLessThanOrEqual(10);
  });
  it("switches method after repeated failures", () => {
    const p = generatePlan({ today: "2026-03-01", budgetMinutes: 40, topics: [topic({ failStreak: 3 })], exams: [], tasks: [], dueCardsTotal: 0, now });
    expect(p.items[0].method).toBe("error_analysis");
  });
  it("schedules overdue tasks first", () => {
    const p = generatePlan({
      today: "2026-03-01", budgetMinutes: 60, topics: [topic({})], exams: [], dueCardsTotal: 0, now,
      tasks: [{ id: "x", title: "שיעורי בית", dueDate: "2026-02-28", priority: 1, estimatedMinutes: 20, size: "medium" }],
    });
    expect(p.items[0].taskId).toBe("x");
    expect(p.items[0].reasons[0]).toContain("באיחור");
  });
});
