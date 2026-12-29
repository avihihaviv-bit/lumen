/** Lesson decks: the same format as the ultimate-teacher skill (see .claude/skills/ultimate-teacher/SKILL.md). */
export type Slide = { type: string; [k: string]: unknown };
/** practice: a sheet of exercises on its own (hints, more than one try). math: answers are compared as math ("x = 3", spaces and minus signs do not matter) and nothing is read aloud.
 * exam: a test — one try per question, no hints, unanswered questions count as wrong. */
export type Lesson = { id: string; title: string; slides: Slide[]; exam?: boolean; practice?: boolean; math?: boolean };

const REQUIRED: Record<string, string[]> = {
  title: ["title"],
  concept: ["title"],
  table: ["title", "headers", "rows"],
  steps: ["title", "steps"],
  mcq: ["question", "options", "answer"],
  fill: ["title", "items"],
  match: ["title", "pairs"],
  flashcards: ["title", "cards"],
  video: ["title"],
  mistakes: ["title", "items"],
  summary: ["title", "points"],
};
export const PRACTICE_TYPES = ["mcq", "fill", "match", "flashcards"];

const filled = (v: unknown) => typeof v === "string" && v.trim() !== "";
const strArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

/** Returns the problems with one slide, or [] when it will render and work. */
export function slideProblems(s: Slide): string[] {
  const t = s.type;
  if (!(t in REQUIRED)) return [`unknown type ${t}`];
  const out = REQUIRED[t].filter((k) => s[k] === undefined || s[k] === null || s[k] === "").map((k) => `missing ${k}`);
  if (out.length) return out;
  if (t === "mcq") {
    if (!strArr(s.options) || s.options.length < 2 || !s.options.every(filled)) out.push("options");
    else if (!Number.isInteger(s.answer) || (s.answer as number) < 0 || (s.answer as number) >= s.options.length) out.push("answer index");
  }
  if (t === "table") {
    if (!strArr(s.headers) || !Array.isArray(s.rows) || !(s.rows as unknown[]).every((r) => strArr(r) && r.length === (s.headers as string[]).length)) out.push("table rows");
  }
  if (t === "fill" && !(Array.isArray(s.items) && s.items.length > 0 && (s.items as Record<string, unknown>[]).every((x) => typeof x.before === "string" && (filled(x.answer) || (strArr(x.answer) && x.answer.length > 0 && x.answer.every(filled)))))) out.push("fill items");
  if (t === "match") {
    const p = s.pairs as unknown[];
    if (!Array.isArray(p) || p.length < 2 || !p.every((x) => strArr(x) && x.length === 2) || new Set(p.map((x) => (x as string[])[1])).size !== p.length) out.push("pairs");
  }
  if (t === "mistakes" && !(Array.isArray(s.items) && s.items.length > 0 && (s.items as Record<string, unknown>[]).every((x) => filled(x.wrong) && filled(x.right)))) out.push("mistake items");
  if (t === "flashcards" && !(Array.isArray(s.cards) && s.cards.length > 0 && (s.cards as Record<string, unknown>[]).every((c) => filled(c.front) && filled(c.back)))) out.push("cards");
  if ((t === "concept" || t === "summary") && s.points !== undefined && !strArr(s.points)) out.push("points");
  if (t === "steps" && !(Array.isArray(s.steps) && (s.steps as Record<string, unknown>[]).every((x) => typeof x.text === "string"))) out.push("steps");
  if (t === "video") {
    // Only search links are allowed from generated lessons: a made-up video URL would look real.
    const links = (s.links as { url?: string }[] | undefined) ?? [];
    if (links.some((l) => !String(l.url ?? "").startsWith("https://www.youtube.com/results?search_query="))) out.push("video links must be YouTube searches");
  }
  return out;
}

/**
 * Moves fields that models often use under other names onto the ones the deck renders, so no
 * content is silently dropped (concept tip/example → note/points, steps example → text, mcq title → kicker).
 */
export function normalizeSlide(s: Slide): Slide {
  const o: Slide = { ...s };
  if (o.type === "concept") {
    const ex = o.example as { en?: string; he?: string } | undefined;
    if (ex && typeof ex.en === "string") {
      const line = ex.en.includes("[[") ? ex.en : `[[${ex.en}]]`;
      o.points = [...(Array.isArray(o.points) ? (o.points as string[]) : []), ex.he ? `${line} — ${ex.he}` : line];
    }
    if (typeof o.tip === "string" && !o.note) o.note = o.tip;
    delete o.example;
    delete o.tip;
  }
  if (o.type === "steps" && Array.isArray(o.steps)) {
    o.steps = (o.steps as Record<string, unknown>[]).map((x) =>
      typeof x.example === "string" && typeof x.text === "string" ? { ...x, text: `${x.text} ${x.example.includes("[[") ? x.example : `[[${x.example}]]`}` } : x,
    );
  }
  // Numbers written as text, and answers written as numbers, are the same answers.
  if (o.type === "mcq") {
    if (Array.isArray(o.options)) o.options = o.options.map((x) => (typeof x === "number" ? String(x) : x));
    if (typeof o.answer === "string" && /^\s*\d+\s*$/.test(o.answer)) o.answer = Number(o.answer);
  }
  if (o.type === "fill" && Array.isArray(o.items)) {
    const text = (v: unknown) => (typeof v === "number" ? String(v) : v);
    o.items = (o.items as Record<string, unknown>[]).map((x) => ({ ...x, before: x.before ?? "", answer: Array.isArray(x.answer) ? x.answer.map(text).filter((v) => v !== "") : text(x.answer) }));
  }
  if (o.type === "mcq" && typeof o.title === "string" && !o.kicker) o.kicker = o.title;
  return o;
}

/** Keeps only slides that work; returns null if what remains isn't a real lesson. */
export function sanitizeLesson(l: Lesson): Lesson | null {
  const slides = l.slides.map(normalizeSlide).filter((s) => slideProblems(s).length === 0);
  const has = (t: string) => slides.some((s) => s.type === t);
  if (slides.length < 6 || !has("mistakes") || !slides.some((s) => PRACTICE_TYPES.includes(s.type))) return null;
  return { ...l, slides };
}

/** A test only has questions that get a grade (mcq, fill) plus title/concept/summary slides. */
export function sanitizeTest(l: Lesson): Lesson | null {
  const slides = l.slides.map(normalizeSlide).filter((s) => ["title", "concept", "summary", "mcq", "fill"].includes(s.type) && slideProblems(s).length === 0);
  const questions = slides.reduce((n, s) => n + (s.type === "mcq" ? 1 : s.type === "fill" ? (s.items as unknown[]).length : 0), 0);
  if (questions < 6) return null;
  return { ...l, slides, exam: true };
}

/** A practice sheet has the same slides as a test, but keeps its hints and allows more tries. */
export function sanitizePractice(l: Lesson): Lesson | null {
  const t = sanitizeTest(l);
  if (!t) return null;
  const p: Lesson = { ...t, practice: true };
  delete p.exam;
  return p;
}

/** The lesson's own questions as a test, for when the AI gave no usable one: one try each, without the hints. */
export function questionsOf(l: Lesson): Slide[] {
  return l.slides
    .filter((s) => s.type === "mcq" || s.type === "fill")
    .map((s) => {
      const q: Slide = { ...s };
      delete q.hint;
      if (q.type === "fill") q.items = (q.items as Record<string, unknown>[]).map((x) => ({ ...x, hint: undefined }));
      return q;
    });
}

/** "lesson-id-test" or "lesson-id-practice" → "lesson-id" (they belong to the lesson). */
export const baseLessonId = (id: string) => id.replace(/-(test|practice)$/, "");
