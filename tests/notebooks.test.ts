import { describe, expect, it } from "vitest";
import { NOTEBOOK_COLORS, NOTEBOOK_COLOR_KEYS, NOTEBOOK_STICKERS, coverOf } from "@/lib/notebooks";
import { SUBJECT_COLORS } from "@/lib/colors";

describe("notebooks", () => {
  it("unknown cover colors fall back to the default", () => {
    expect(coverOf("nope")).toEqual(NOTEBOOK_COLORS.indigo);
    expect(coverOf("green")).toEqual(NOTEBOOK_COLORS.green);
  });
  it("every subject color can be a cover color (a notebook can take its subject's color)", () => {
    for (const k of Object.keys(SUBJECT_COLORS)) expect(NOTEBOOK_COLOR_KEYS).toContain(k);
  });
  it("'no sticker' is an option", () => {
    expect(NOTEBOOK_STICKERS[0]).toBe("");
  });
});

import { markdownToNotebook } from "@/lib/notebooks";
describe("markdownToNotebook", () => {
  it("turns a summary into clean notebook text", () => {
    const md = "## חוק ניוטון השני\n\n**כוח** שווה מסה כפול *תאוצה*:\n\n- F = m·a\n- יחידות: [ניוטון](https://x.y)\n\n| גודל | יחידה |\n|---|---|\n| כוח | N |\n\n\n\n> שימו לב";
    expect(markdownToNotebook(md)).toBe("חוק ניוטון השני:\n\nכוח שווה מסה כפול תאוצה:\n\n• F = m·a\n• יחידות: ניוטון\n\nגודל · יחידה\nכוח · N\n\nשימו לב");
  });
  it("keeps math like 2*3*4 and a*b", () => {
    expect(markdownToNotebook("2*3*4 = 24")).toBe("2*3*4 = 24");
  });
});
describe("markdownToNotebook headings", () => {
  it("adds a colon only when the heading has no punctuation", () => {
    expect(markdownToNotebook("# מה זה כוח?\nטקסט")).toBe("מה זה כוח?\nטקסט");
  });
});
