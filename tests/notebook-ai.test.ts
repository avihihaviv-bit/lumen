import { describe, expect, it } from "vitest";
import { NB_AI_MAX_TURNS, trimTurns } from "@/lib/notebook-ai";

describe("notebook AI chat history", () => {
  it("sends a short chat as it is", () => {
    const t = [{ q: "", a: "הסבר" }, { q: "תפרט עוד", a: "פירוט" }];
    expect(trimTurns(t)).toEqual(t);
    expect(trimTurns([])).toEqual([]);
  });
  it("keeps the opening answer and the latest turns, within the server's limits", () => {
    const t = Array.from({ length: 20 }, (_, i) => ({ q: i ? `שאלה ${i}` : "", a: "א".repeat(300) + i }));
    const r = trimTurns(t);
    expect(r).toHaveLength(NB_AI_MAX_TURNS);
    expect(r[0]).toEqual(t[0]);
    expect(r[r.length - 1]).toEqual(t[19]);
    const big = trimTurns(Array.from({ length: 6 }, () => ({ q: "ש".repeat(900), a: "א".repeat(9000) })));
    expect(big.every((x) => x.a.length <= 4000 && x.q.length <= 500)).toBe(true);
    expect(big.reduce((n, x) => n + x.a.length, 0)).toBeLessThanOrEqual(12_000);
  });
});
