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

export function parseNumber(s: string): number | null {
  const cleaned = s.replace(/,/g, "").replace(/\s/g, "").replace(/−/g, "-");
  const frac = cleaned.match(/^(-?\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
  if (frac) {
    const d = Number(frac[2]);
    return d === 0 ? null : Number(frac[1]) / d;
  }
  const n = Number(cleaned);
  return Number.isFinite(n) && cleaned !== "" ? n : null;
}

/** Returns true/false for auto-gradable types, or null when it needs AI/self grading (open). */
export function autoGrade(q: GradableQuestion, response: string | null | undefined): boolean | null {
  if (response == null || response === "") return false;
  switch (q.type) {
    case "mcq":
      return String(response) === String(q.answer);
    case "tf":
      return normalizeText(response) === normalizeText(q.answer);
    case "numeric": {
      const a = parseNumber(q.answer);
      const r = parseNumber(response);
      if (a === null || r === null) return normalizeText(q.answer) === normalizeText(response);
      const tol = Math.max(1e-6, Math.abs(a) * 0.005);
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
      if ([10, 0.1, 100, 0.01].some((k) => Math.abs(ratio - k) < 1e-9)) return "calculation";
      if (Math.abs(a - r) / Math.max(1, Math.abs(a)) < 0.15) return "calculation";
      return "method";
    }
  }
  if (timeSpentSec < Math.max(8, avgTimeSec * 0.3)) return "careless";
  return "misunderstanding";
}
