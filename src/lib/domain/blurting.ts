/**
 * Deterministic Blurting comparison: extracts key terms from the source and
 * checks which ones appear in what the student recalled from memory.
 */
const STOP = new Set(
  (
    "של את על עם זה זו זאת הוא היא הם הן אני אנחנו אתה את אתם כי אם או גם לא כן יש אין היה היתה היו להיות כל כמו בין אחרי לפני תחת מתוך אשר שבו שבה כאשר מאוד יותר פחות עוד רק אבל אלא לכן כך מה מי איך למה כדי אותו אותה אותם " +
    "the a an and or of to in on for with is are was were be been this that these those it its as at by from not but which who whom what when where why how can could will would should may might than then there their they them we you he she his her our your also into over such only more most other some any each"
  )
    .split(/\s+/)
    .filter(Boolean),
);

const PREFIXES = ["וה", "שה", "וב", "ול", "ומ", "כש", "ה", "ו", "ב", "ל", "מ", "ש", "כ"];

export function normalizeTerm(w: string): string {
  let t = w.toLowerCase().replace(/[֑-ׇ]/g, "").replace(/[^\p{L}\p{N}]/gu, "");
  if (/^[א-ת]/.test(t) && t.length > 4) {
    for (const p of PREFIXES) {
      if (t.startsWith(p) && t.length - p.length >= 3) {
        t = t.slice(p.length);
        break;
      }
    }
  }
  return t;
}

export function keyTerms(text: string, max = 40): string[] {
  const counts = new Map<string, number>();
  for (const raw of text.split(/\s+/)) {
    const t = normalizeTerm(raw);
    if (t.length < 3 || STOP.has(t) || /^\d+$/.test(t)) continue;
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  // Numbers and years are often key facts (dates, values) — keep them as terms too.
  for (const n of text.match(/\b\d{2,4}\b/g) ?? []) counts.set(n, (counts.get(n) ?? 0) + 2);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, max)
    .map(([t]) => t);
}

export function compareRecall(source: string, recall: string) {
  const terms = keyTerms(source);
  const recalled = new Set(recall.split(/\s+/).map(normalizeTerm));
  const recallText = recall.toLowerCase();
  const hit: string[] = [];
  const missed: string[] = [];
  for (const t of terms) (recalled.has(t) || recallText.includes(t) ? hit : missed).push(t);
  const coverage = terms.length ? Math.round((hit.length / terms.length) * 100) : 0;
  return { coverage, hit, missed, total: terms.length };
}
