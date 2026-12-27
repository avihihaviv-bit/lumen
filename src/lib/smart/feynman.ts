import type { FeynmanTopic } from "./content";

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\u0591-\u05C7]/g, "") // niqqud / cantillation
    .replace(/[׳']/g, "'")
    .replace(/[״"]/g, '"')
    .replace(/\s+/g, " ");

/** Works without AI: which key ideas the explanation mentions, and which misconceptions it shows. */
export function checkFeynman(t: FeynmanTopic, explanation: string) {
  const text = norm(explanation);
  const covered: string[] = [];
  const missing: string[] = [];
  for (const i of t.ideas) (i.terms.some((term) => text.includes(norm(term))) ? covered : missing).push(i.idea);
  const wrong = t.misconceptions.filter((m) => m.terms.some((term) => text.includes(norm(term)))).map((m) => m.fix);
  const words = explanation.trim().split(/\s+/).length;
  const base = Math.round((covered.length / t.ideas.length) * 100);
  const score = Math.max(0, Math.min(100, base - wrong.length * 15 - (words < 15 ? 10 : 0)));
  return { covered, missing, wrong, score, words };
}
