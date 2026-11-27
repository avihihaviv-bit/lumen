import { describe, it, expect } from "vitest";
import { schedule, type SrsCard } from "@/lib/domain/srs";

const now = new Date("2026-01-01T10:00:00Z");
const fresh: SrsCard = { state: "new", intervalDays: 0, ease: 2.5, reps: 0, lapses: 0 };
const days = (d: Date) => (d.getTime() - now.getTime()) / 864e5;

describe("srs", () => {
  it("new card: again → 10 minutes, good → 1 day, easy → 4 days", () => {
    expect(days(schedule(fresh, 1, now).dueAt) * 1440).toBeCloseTo(10);
    expect(days(schedule(fresh, 3, now).dueAt)).toBeCloseTo(1);
    expect(schedule(fresh, 3, now).state).toBe("review");
    expect(days(schedule(fresh, 4, now).dueAt)).toBeCloseTo(4);
  });
  it("review intervals grow with ease and good ratings", () => {
    let c: SrsCard = { state: "review", intervalDays: 4, ease: 2.5, reps: 3, lapses: 0 };
    const r = schedule(c, 3, now);
    expect(r.intervalDays).toBeCloseTo(10);
    c = r;
    expect(schedule(c, 3, now).intervalDays).toBeCloseTo(25);
    expect(schedule(c, 4, now).intervalDays).toBeGreaterThan(schedule(c, 3, now).intervalDays);
    expect(schedule(c, 2, now).intervalDays).toBeLessThan(schedule(c, 3, now).intervalDays);
  });
  it("lapse sends card to relearning, lowers ease, counts lapse", () => {
    const c: SrsCard = { state: "review", intervalDays: 20, ease: 2.5, reps: 5, lapses: 0 };
    const r = schedule(c, 1, now);
    expect(r.state).toBe("relearning");
    expect(r.lapses).toBe(1);
    expect(r.ease).toBeCloseTo(2.3);
    expect(days(r.dueAt) * 1440).toBeCloseTo(10);
    const back = schedule(r, 3, now);
    expect(back.state).toBe("review");
    expect(back.intervalDays).toBeCloseTo(10);
  });
  it("ease never drops below 1.3 and interval is capped", () => {
    let c: SrsCard = { state: "review", intervalDays: 300, ease: 1.35, reps: 9, lapses: 3 };
    c = schedule(c, 2, now);
    expect(c.ease).toBeGreaterThanOrEqual(1.3);
    expect(schedule({ ...c, ease: 3 }, 4, now).intervalDays).toBeLessThanOrEqual(365);
  });
});
