import { describe, it, expect } from "vitest";
import { isExamLike, parseIcs } from "@/lib/domain/ics";

const ICS = [
  "BEGIN:VCALENDAR",
  "BEGIN:VEVENT",
  "SUMMARY:מבחן במתמטיקה – פרק 3",
  "DTSTART;VALUE=DATE:20270105",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "SUMMARY:English test\\, unit 4",
  "DTSTART:20270110T220000Z",
  "DESCRIPTION:Present Perfect\\nand V3",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "SUMMARY:טיול שנתי",
  "DTSTART;TZID=Asia/Jerusalem:20270112T080000",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "SUMMARY:בוחן בפיזיקה על חוקי ניוטון ותנועה במהירות קבו",
  " עה",
  "DTSTART;VALUE=DATE:20270114",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

describe("school calendar (.ics)", () => {
  it("reads all-day, UTC and local-time events, with folded lines", () => {
    const ev = parseIcs(ICS);
    expect(ev.map((e) => e.date)).toEqual(["2027-01-05", "2027-01-11", "2027-01-12", "2027-01-14"]);
    expect(ev[1].summary).toBe("English test, unit 4");
    expect(ev[1].description).toBe("Present Perfect and V3");
    expect(ev[3].summary).toContain("במהירות קבועה");
  });
  it("keeps only test-like events", () => {
    expect(parseIcs(ICS).filter((e) => isExamLike(e.summary)).map((e) => e.date)).toEqual(["2027-01-05", "2027-01-11", "2027-01-14"]);
  });
});
