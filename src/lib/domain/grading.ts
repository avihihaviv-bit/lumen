/** Deterministic grading for closed question types + rule-based mistake hints. */

export type GradableQuestion = { type: string; answer: string; options?: string[] };

export function normalizeText(s: string) {
  return s
    .trim()
    .toLowerCase()
    .replace(/[֑-ׇ]/g, "") // Hebrew niqqud
    .replace(/[״"'׳`]/g, "")
    .replace(/\s+/g, " ");
}

/**
 * Reads a number the way a student writes it: 1,250 · 1.5 · 1,5 · 3/4 · -3/4 · 1 1/2 · 50% · x = 5 · 12 ס"מ.
 * Anything else (two numbers, an expression) is null.
 */
export function parseNumber(s: string): number | null {
  let t = s
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[−–]/g, "-")
    .trim()
    .replace(/^[a-zא-ת]\s*=\s*/i, "");
  // What comes after the number may only be a unit.
  const m = t.match(/^([-+]?[\d.,\s/]*\d)\s*(?:%|°|₪|\$|€|[a-zA-Zא-ת][^\d]*)?\.?$/);
  if (!m) return null;
  t = m[1].trim();
  if (/^[-+]?\d+,\d{1,2}$/.test(t)) t = t.replace(",", ".");
  t = t.replace(/,(?=\d{3}(\D|$))/g, "");
  const mixed = t.match(/^([-+]?)(?:(\d+)\s+)?(\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)$/);
  if (mixed) {
    const d = Number(mixed[4]);
    return d === 0 ? null : (mixed[1] === "-" ? -1 : 1) * (Number(mixed[2] ?? 0) + Number(mixed[3]) / d);
  }
  const n = Number(t.replace(/^\+/, ""));
  return t !== "" && Number.isFinite(n) ? n : null;
}

/** Returns true/false for auto-gradable types, or null when it needs AI/self grading (open). */
export function autoGrade(q: GradableQuestion, response: string | null | undefined): boolean | null {
  if (response == null || response.trim() === "") return false;
  switch (q.type) {
    case "mcq":
      return String(response) === String(q.answer);
    case "tf":
      return normalizeText(response) === normalizeText(q.answer);
    case "numeric": {
      const a = parseNumber(q.answer);
      const r = parseNumber(response);
      if (a === null || r === null) return normalizeText(q.answer) === normalizeText(response);
      // Rounding is fine for a decimal answer; a whole number has to be exact (251 isn't 250).
      const tol = Number.isInteger(a) && Number.isInteger(r) ? 0 : Math.max(1e-6, Math.abs(a) * 0.005);
      return Math.abs(a - r) <= tol;
    }
    default:
      return null;
  }
}

/**
 * Rule-based first guess at the mistake category. The student can always
 * override it, and the AI (when configured) can refine it.
 */
export function guessMistake(q: GradableQuestion, response: string | null, timeSpentSec: number, avgTimeSec: number): string | null {
  if (response == null || response === "") return timeSpentSec > avgTimeSec * 1.5 ? "time" : "knowledge";
  if (q.type === "numeric") {
    const a = parseNumber(q.answer);
    const r = parseNumber(response);
    if (a !== null && r !== null) {
      if (Math.abs(a + r) < 1e-9 && a !== 0) return "careless"; // sign error
      const ratio = r / a;
      if (a !== 0 && [10, 0.1, 100, 0.01].some((k) => Math.abs(ratio - k) < 1e-9)) return "calculation";
      if (Math.abs(a - r) / Math.max(1, Math.abs(a)) < 0.15) return "calculation";
      return "method";
    }
  }
  if (timeSpentSec < Math.max(8, avgTimeSec * 0.3)) return "careless";
  return "misunderstanding";
}
