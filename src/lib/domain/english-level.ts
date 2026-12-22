/** The student's English level, computed only from real answers (level check + finished lessons). */

export const LEVEL_TOPICS = [
  { id: "english-v3", name: "V3 · הצורה השלישית" },
  { id: "simple-tenses", name: "זמני Simple" },
  { id: "conditionals", name: "Conditionals 0 · 1 · 2" },
  { id: "argumentative-essay", name: "כתיבה טיעונית" },
] as const;
export type LevelTopic = (typeof LEVEL_TOPICS)[number]["id"];
export type Level = "beginner" | "intermediate" | "advanced";
export const LEVEL_HE: Record<Level, string> = { beginner: "מתחיל", intermediate: "בינוני", advanced: "מתקדם" };

export type PlacementQ = { topic: LevelTopic; weight: 1 | 2 | 3; q: string; options: string[]; answer: number; explain: string };

/** Hand-written and checked: three per topic, easy → hard. */
export const PLACEMENT: PlacementQ[] = [
  { topic: "english-v3", weight: 1, q: "I have ___ my homework.", options: ["do", "did", "done", "doing"], answer: 2, explain: "have + V3: do → did → done." },
  { topic: "english-v3", weight: 2, q: "She has ___ to London twice.", options: ["went", "go", "been", "going"], answer: 2, explain: "have/has been to = ביקר שם (וחזר). went הוא V2, לא V3." },
  { topic: "english-v3", weight: 3, q: "The letter was ___ yesterday.", options: ["wrote", "written", "writed", "writing"], answer: 1, explain: "סביל: was + V3. write → wrote → written." },
  { topic: "simple-tenses", weight: 1, q: "He ___ football every day.", options: ["play", "plays", "played", "playing"], answer: 1, explain: "Present Simple, he/she/it מוסיפים s: plays." },
  { topic: "simple-tenses", weight: 2, q: "Yesterday we ___ a movie.", options: ["watch", "watches", "watched", "will watch"], answer: 2, explain: "Yesterday = עבר שהסתיים → Past Simple: watched." },
  { topic: "simple-tenses", weight: 3, q: "Choose the correct question:", options: ["Does she like pizza?", "Do she like pizza?", "Does she likes pizza?", "Did she liked pizza?"], answer: 0, explain: "Does + she + V1 (בלי s). ה-s עוברת ל-does." },
  { topic: "conditionals", weight: 1, q: "If you heat ice, it ___.", options: ["melts", "melted", "would melt", "will melted"], answer: 0, explain: "Zero conditional (עובדה): If + Present, Present." },
  { topic: "conditionals", weight: 2, q: "If it rains tomorrow, we ___ at home.", options: ["stay", "will stay", "would stay", "stayed"], answer: 1, explain: "First conditional (אפשרי): If + Present, will + V1." },
  { topic: "conditionals", weight: 3, q: "If I ___ rich, I would travel the world.", options: ["am", "will be", "were", "would be"], answer: 2, explain: "Second conditional (דמיוני): If + Past, would + V1. עם I משתמשים ב-were." },
  { topic: "argumentative-essay", weight: 1, q: "What is a thesis statement?", options: ["המשפט שמציג את העמדה המרכזית של החיבור", "סיכום הטיעון האחרון", "שאלה שפותחת את החיבור", "רשימת מקורות"], answer: 0, explain: "ה-thesis מופיע בפתיחה ואומר מה העמדה שלך." },
  { topic: "argumentative-essay", weight: 2, q: "Which word introduces a counter-argument?", options: ["Furthermore", "However", "Firstly", "In addition"], answer: 1, explain: "However מציג טענה נגדית. השאר מוסיפים טיעון באותו כיוון." },
  { topic: "argumentative-essay", weight: 3, q: "What is the order of a PEEL paragraph?", options: ["Evidence → Point → Link → Explain", "Point → Explain → Link → Evidence", "Point → Evidence → Explain → Link", "Link → Point → Evidence → Explain"], answer: 2, explain: "Point (טענה) → Evidence (ראיה) → Explain (הסבר) → Link (חיבור ל-thesis)." },
];

export function levelOf(pct: number): Level {
  return pct >= 75 ? "advanced" : pct >= 45 ? "intermediate" : "beginner";
}

/** Weighted score per topic from the level check answers (index per question, -1 = skipped). */
export function scorePlacement(answers: number[]) {
  const byTopic: Partial<Record<LevelTopic, number>> = {};
  let got = 0;
  let max = 0;
  for (const t of LEVEL_TOPICS) {
    const qs = PLACEMENT.map((q, i) => ({ q, a: answers[i] })).filter((x) => x.q.topic === t.id);
    const tMax = qs.reduce((s, x) => s + x.q.weight, 0);
    const tGot = qs.reduce((s, x) => s + (x.a === x.q.answer ? x.q.weight : 0), 0);
    byTopic[t.id] = Math.round((tGot / tMax) * 100);
    got += tGot;
    max += tMax;
  }
  const pct = Math.round((got / max) * 100);
  return { pct, level: levelOf(pct), byTopic };
}

export type LevelEvent = { at: Date; source: "placement" | "lesson"; byTopic: Partial<Record<LevelTopic, number>> };

/** Latest real score per topic (newest event wins), overall level, weakest topic to study next. */
export function computeLevel(events: LevelEvent[]) {
  const latest: Partial<Record<LevelTopic, { pct: number; at: Date; source: LevelEvent["source"] }>> = {};
  for (const e of [...events].sort((a, b) => a.at.getTime() - b.at.getTime()))
    for (const [k, v] of Object.entries(e.byTopic)) if (typeof v === "number") latest[k as LevelTopic] = { pct: v, at: e.at, source: e.source };
  const topics = LEVEL_TOPICS.map((t) => ({ ...t, score: latest[t.id]?.pct ?? null }));
  const known = topics.filter((t) => t.score !== null) as (typeof topics[number] & { score: number })[];
  if (!known.length) return { level: null, pct: null, topics, weakest: null, coverage: 0 };
  const pct = Math.round(known.reduce((s, t) => s + t.score, 0) / known.length);
  const untested = topics.find((t) => t.score === null);
  const weakest = untested ?? [...known].sort((a, b) => a.score - b.score)[0];
  return { level: levelOf(pct), pct, topics, weakest, coverage: known.length };
}
