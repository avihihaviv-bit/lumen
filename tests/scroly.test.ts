import { describe, it, expect } from "vitest";
import { inQuietHours } from "@/lib/scroly/platform";
const at = (h: number, m = 0) => new Date(2026, 0, 1, h, m);
describe("quiet hours", () => {
  it("handles ranges across midnight", () => {
    expect(inQuietHours(at(23), "22:00", "07:00")).toBe(true);
    expect(inQuietHours(at(6, 59), "22:00", "07:00")).toBe(true);
    expect(inQuietHours(at(12), "22:00", "07:00")).toBe(false);
  });
  it("handles same-day ranges", () => {
    expect(inQuietHours(at(14), "13:00", "15:00")).toBe(true);
    expect(inQuietHours(at(15), "13:00", "15:00")).toBe(false);
  });
});
