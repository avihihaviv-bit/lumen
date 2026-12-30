import { describe, expect, it } from "vitest";
import { decideSave, remember } from "@/lib/notebook-save";
import { countWords } from "@/lib/notebook-content";
import { writingSteps } from "@/lib/domain/gamification";
import { mergeDrafts } from "@/lib/notebook-store";

const T = (m: number) => new Date(Date.UTC(2026, 0, 1, 10, m));
const old = { title: "", content: "שרת", updatedAt: T(10), savedBy: "a", seen: { a: +T(9) } };

describe("saving with bad internet", () => {
  it("a change that comes twice or late is recognised", () => {
    expect(decideSave(old, { title: "", content: "ישן", tab: "a", seq: +T(8), base: T(0).toISOString() })).toBe("had");
    expect(decideSave(old, { title: "", content: "x", tab: "a", seq: +T(9), base: T(0).toISOString() })).toBe("had");
    expect(decideSave(old, { title: "", content: "חדש", tab: "a", seq: +T(11), base: T(0).toISOString() })).toBe("save");
  });
  it("a change that arrived is still recognised after another device wrote", () => {
    const later = { ...old, savedBy: "b", seen: { a: +T(9), b: +T(10) } };
    expect(decideSave(later, { title: "", content: "x", tab: "a", seq: +T(9), base: T(0).toISOString(), background: true })).toBe("had");
  });
  it("two devices: both versions are kept, the newer one on the page", () => {
    expect(decideSave(old, { title: "", content: "ב", tab: "b", seq: +T(20), base: T(5).toISOString(), background: true })).toBe("keep-both");
    expect(decideSave(old, { title: "", content: "ב", tab: "b", seq: +T(7), base: T(5).toISOString(), background: true })).toBe("add-copy");
    expect(decideSave(old, { title: "", content: "ב", tab: "b", seq: +T(20), base: T(10).toISOString() })).toBe("save");
  });
  it("old leftovers without a tab never cover a newer page", () => {
    expect(decideSave(old, { title: "", content: "ישן", seq: +T(7), base: T(5).toISOString(), background: true })).toBe("had");
  });
  it("remembers the latest tabs only", () => {
    let s = {};
    for (let i = 1; i <= 20; i++) s = remember(s, `t${i}`, i);
    expect(Object.keys(s)).toHaveLength(12);
    expect(s).toHaveProperty("t20");
  });
});

describe("opening with changes kept on the device", () => {
  const p = (id: string, m: number) => ({ id, title: "", content: "שרת", updatedAt: T(m).toISOString() });
  it("newer changes are shown and sent, older ones don't cover the page, new pages are added in order", () => {
    const r = mergeDrafts(
      [p("1", 10), p("2", 10)],
      [
        { id: "1", title: "", content: "כאן", at: +T(12), base: T(10).toISOString(), nb: "n" },
        { id: "2", title: "", content: "ישן", at: +T(5), base: T(1).toISOString(), nb: "n" },
        { id: "4", title: "", content: "ד", at: +T(13), base: T(12).toISOString(), nb: "n", create: true },
        { id: "3", title: "", content: "ג", at: +T(14), base: T(11).toISOString(), nb: "n", create: true },
        { id: "9", title: "", content: "אחרת", at: +T(14), nb: "m", create: true },
        { id: "8", title: "", content: "נמחק", at: +T(14), nb: "n" },
      ],
      "n",
    );
    expect(r.pages.map((x) => [x.id, x.content])).toEqual([["1", "כאן"], ["2", "שרת"], ["3", "ג"], ["4", "ד"]]);
    expect(r.queue.map((x) => x.id)).toEqual(["1", "3", "4"]);
    expect(r.behind.map((x) => x.id)).toEqual(["2"]);
  });
});

describe("XP for writing", () => {
  it("a few words earn the first step, then every 20", () => {
    expect([0, 4, 5, 19, 20, 39, 40].map(writingSteps)).toEqual([0, 0, 1, 1, 2, 2, 3]);
  });
  it("counts words, not marks or pictures", () => {
    expect(countWords('<p>שלום לכולם - 3</p><ul><li><p>עוד</p></li></ul><p><img src="/x"></p>')).toBe(4);
  });
});
