import { describe, expect, it } from "vitest";
import { placeSlots, weeklyHours, minutesBySubject } from "@/lib/domain/project-plan";

describe("project plan", () => {
  it("sums minutes per subject", () => {
    const m = minutesBySubject([{ subject: "math", minutes: 60 }, { subject: "math", minutes: 30 }, { subject: "english", minutes: 45 }]);
    expect(m.get("math")).toBe(90);
    expect(m.get("english")).toBe(45);
  });
  it("sizes weekly hours by due date", () => {
    expect(weeklyHours(120, 14)).toBe(1);
    expect(weeklyHours(600, 7)).toBe(4);
    expect(weeklyHours(30, null)).toBe(1);
  });
  it("places non-overlapping slots on different days per subject", () => {
    const busy = [{ dayOfWeek: 0, startTime: "16:00", endTime: "18:00" }];
    const s = placeSlots([{ subject: "math", hours: 2 }, { subject: "physics", hours: 1 }], busy);
    expect(s).toHaveLength(3);
    expect(s.find((x) => x.dayOfWeek === 0)?.startTime ?? "18:00").toBe("18:00");
    const math = s.filter((x) => x.subject === "math");
    expect(new Set(math.map((x) => x.dayOfWeek)).size).toBe(2);
    for (const a of s) for (const b of s) if (a !== b && a.dayOfWeek === b.dayOfWeek) expect(a.startTime).not.toBe(b.startTime);
  });
});
