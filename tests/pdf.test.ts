import { describe, expect, it } from "vitest";
import { pageBreaks, picturesToPdf } from "@/lib/pdf";

describe("PDF of notebook pages", () => {
  it("has a page per picture and a correct table of objects", () => {
    const pdf = picturesToPdf([{ jpeg: new Uint8Array([255, 216, 1]), w: 10, h: 14 }, { jpeg: new Uint8Array([255, 216, 2, 3]), w: 10, h: 14 }], "מדעים");
    const s = Buffer.from(pdf).toString("latin1");
    expect(s.startsWith("%PDF-1.4")).toBe(true);
    expect(s).toContain("/Count 2");
    expect(s).toContain("<FEFF05DE05D305E205D905DD>");
    const at = Number(/startxref\n(\d+)/.exec(s)![1]);
    expect(s.slice(at, at + 4)).toBe("xref");
    [...s.slice(at).matchAll(/^(\d{10}) 00000 n /gm)].forEach((m, i) => expect(s.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`)).toBe(true));
  });
  it("breaks between lines, and keeps pictures and table rows whole", () => {
    expect(pageBreaks(500, 1000, 32, [])).toEqual([{ from: 0, to: 1000 }]);
    const [a, b] = pageBreaks(1500, 1000, 32, [{ top: 900, bottom: 1100, text: false }]);
    expect(a.to).toBe(900);
    expect(b.from).toBe(900);
    // Text that isn't on the lines of the paper (after a table): cut between two of its own lines.
    const [c] = pageBreaks(3000, 1000, 32, [{ top: 10, bottom: 2570, text: true }]);
    expect((c.to - 10) % 32).toBe(0);
    // Taller than a page: cut anyway, and it always ends.
    const all = pageBreaks(5000, 1000, 32, [{ top: 0, bottom: 5000, text: false }]);
    expect(all[all.length - 1].to).toBeGreaterThanOrEqual(5000);
    all.slice(1).forEach((p, i) => expect(p.from).toBe(all[i].to));
  });
});
