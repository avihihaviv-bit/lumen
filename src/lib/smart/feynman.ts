import type { FeynmanTopic } from "./content";

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\u0591-\u05C7]/g, "") // niqqud / cantillation
    .replace(/[׳']/g, "'")
    .replace(/[״"]/g, '"')
    .replace(/\s+/g, " ");

const LETTER = /[a-z0-9\u05d0-\u05ea]/;
/**
 * Where a term stands in the text, or -1. "o2" is not in "co2" and "כי" is not in "צריכים":
 * a term in Latin letters, or a very short one, has to stand on its own.
 */
function find(text: string, term: string) {
  const whole = /^[a-z]/.test(term) || term.length <= 2;
  for (let i = text.indexOf(term); i >= 0; i = text.indexOf(term, i + 1)) {
    if (!whole) return i;
    const before = text[i - 1] ?? " ";
    // A Hebrew prefix may be joined to a word: "וכי", "מ-CO2".
    const free = !LETTER.test(before) || (/[והשבלמכ]/.test(before) && !LETTER.test(text[i - 2] ?? " "));
    if (free && !LETTER.test(text[i + term.length] ?? " ")) return i;
  }
  return -1;
}
/** "לא נכון ש…", "טעות לחשוב ש…": the student rejects the misconception, which is the right thing to say. */
const denied = (text: string, at: number) => /(?:לא נכון|לא נכונה|אין זה נכון|טעות|טועים|שגוי|בטעות)[^.!?\n]{0,25}$/.test(text.slice(Math.max(0, at - 45), at));

/** Works without AI: which key ideas the explanation mentions, and which misconceptions it shows. */
export function checkFeynman(t: FeynmanTopic, explanation: string) {
  const text = norm(explanation);
  const covered: string[] = [];
  const missing: string[] = [];
  for (const i of t.ideas) (i.terms.some((term) => find(text, norm(term)) >= 0) ? covered : missing).push(i.idea);
  const wrong = t.misconceptions.filter((m) => m.terms.some((term) => {
    const at = find(text, norm(term));
    return at >= 0 && !denied(text, at);
  })).map((m) => m.fix);
  const words = explanation.trim().split(/\s+/).length;
  const base = Math.round((covered.length / t.ideas.length) * 100);
  const score = Math.max(0, Math.min(100, base - wrong.length * 15 - (words < 15 ? 10 : 0)));
  return { covered, missing, wrong, score, words };
}
