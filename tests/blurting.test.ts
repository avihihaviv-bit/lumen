import { describe, it, expect } from "vitest";
import { compareRecall, keyTerms, normalizeTerm } from "@/lib/domain/blurting";

describe("blurting", () => {
  it("strips Hebrew prefixes and stopwords", () => {
    expect(normalizeTerm("והמהפכה")).toBe("מהפכה");
    expect(keyTerms("של את על המהפכה הצרפתית פרצה בשנת 1789 המהפכה")).toContain("מהפכה");
    expect(keyTerms("המהפכה פרצה בשנת 1789")).toContain("1789");
  });
  it("measures coverage of key terms", () => {
    const src = "המהפכה הצרפתית פרצה בשנת 1789 בעקבות משבר כלכלי, אי שוויון חברתי ורעיונות הנאורות";
    const r = compareRecall(src, "המהפכה הצרפתית התחילה ב-1789 בגלל משבר כלכלי");
    expect(r.coverage).toBeGreaterThan(30);
    expect(r.missed).toContain("נאורות");
    expect(compareRecall(src, "").coverage).toBe(0);
  });
});
