import { describe, expect, it } from "vitest";
import { schedule, formatInterval } from "@/lib/domain/srs";
import { isExamLike, parseIcs } from "@/lib/domain/ics";
import { parseAnswer } from "@/lib/smart/math";
import { shuffle } from "@/components/smart/shared";

describe("spaced repetition after a lapse", () => {
  it("keeps the reduced interval when a card is forgotten twice in a row", () => {
    const lapsed = schedule({ state: "review", intervalDays: 40, ease: 2.5, reps: 5, lapses: 0 }, 1);
    const again = schedule(lapsed, 1);
    expect(again.intervalDays).toBe(20);
    expect(schedule(again, 3).intervalDays).toBe(20);
  });
  it("speaks Hebrew for one and two days", () => {
    expect([1, 2, 3].map(formatInterval)).toEqual(["יום", "יומיים", "3 ימים"]);
  });
});

describe("school calendar", () => {
  it("ignores the description of a reminder inside the event", () => {
    const ics = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:מבחן\nDTSTART;VALUE=DATE:20270105\nDESCRIPTION:פרק 3\nBEGIN:VALARM\nDESCRIPTION:Reminder\nEND:VALARM\nEND:VEVENT\nEND:VCALENDAR";
    expect(parseIcs(ics)).toEqual([{ summary: "מבחן", date: "2027-01-05", description: "פרק 3" }]);
  });
  it("needs a whole English word", () => {
    expect(isExamLike("Math test")).toBe(true);
    expect(isExamLike("Quizzes")).toBe(true);
    expect(isExamLike("Latest news and contest")).toBe(false);
  });
});

describe("answers in math", () => {
  it("reads thousands and decimal commas", () => {
    expect(parseAnswer("1,125")).toBe(1125);
    expect(parseAnswer("-1,5")).toBe(-1.5);
    expect(parseAnswer("\u200e-3")).toBe(-3);
  });
});

it("shuffle keeps every item and mixes evenly", () => {
  const first = [0, 0, 0];
  for (let i = 0; i < 6000; i++) {
    const r = shuffle([0, 1, 2]);
    expect([...r].sort()).toEqual([0, 1, 2]);
    first[r[0]]++;
  }
  for (const n of first) expect(Math.abs(n - 2000)).toBeLessThan(250);
});
