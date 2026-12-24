import { describe, expect, it } from "vitest";
import { SCHOOL_SUBJECTS, lessonLang, sameSubject, schoolSubject } from "@/lib/school-subjects";

describe("school subjects", () => {
  it("has the core subjects, without duplicates", () => {
    for (const n of ["מתמטיקה", "אנגלית", "לשון", "ספרות", "תנ״ך", "היסטוריה", "מדעים", "פיזיקה", "ערבית", "גאוגרפיה", "אזרחות"]) expect(schoolSubject(n), n).toBeTruthy();
    expect(new Set(SCHOOL_SUBJECTS.map((s) => s.name)).size).toBe(SCHOOL_SUBJECTS.length);
  });
  it("matches names written differently", () => {
    expect(sameSubject('תנ"ך', "תנ״ך")).toBe(true);
    expect(sameSubject("תנך", "תנ״ך")).toBe(true);
    expect(sameSubject("מתמטיקה", "פיזיקה")).toBe(false);
  });
  it("picks the lesson language from the subject", () => {
    expect(lessonLang("אנגלית")).toBe("en-US");
    expect(lessonLang("ערבית")).toBe("ar-IL");
    expect(lessonLang("English 2")).toBe("en-US");
    expect(lessonLang("מתמטיקה")).toBe("he-IL");
  });
});

import { NOTEBOOK_STICKERS } from "@/lib/notebooks";
describe("notebook stickers", () => {
  it("every school subject's emoji can be a notebook sticker", () => {
    for (const s of SCHOOL_SUBJECTS) expect(NOTEBOOK_STICKERS as readonly string[], s.name).toContain(s.emoji);
  });
});
