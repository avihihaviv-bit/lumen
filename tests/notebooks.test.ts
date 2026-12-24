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
