/**
 * Topic mastery model.
 * Tracks accuracy, a forgetting-curve stability estimate, cognitive level
 * (recall → understand → apply → transfer) and failure streaks.
 */
export const LEVELS = ["recall", "understand", "apply", "transfer"] as const;
export type CognitiveLevel = (typeof LEVELS)[number];
export type MasteryLevel = CognitiveLevel | "none";

export type MasteryState = {
  understanding: number;
  attempts: number;
  correct: number;
  recentAccuracy: number;
  confidence: number;
  stabilityDays: number;
  level: MasteryLevel;
  levelScores: Record<string, { attempts: number; correct: number }>;
  mistakes: Record<string, number>;
  lastReviewedAt: Date | null;
  lastSuccessAt: Date | null;
  failStreak: number;
};

export const emptyMastery = (): MasteryState => ({
  understanding: 0,
  attempts: 0,
  correct: 0,
  recentAccuracy: 0,
  confidence: 0,
  stabilityDays: 1,
  level: "none",
  levelScores: {},
  mistakes: {},
  lastReviewedAt: null,
  lastSuccessAt: null,
  failStreak: 0,
});

export type MasteryEvent = {
  /** 0..1 (1 = fully correct) */
  score: number;
  level: CognitiveLevel;
  mistakeType?: string | null;
  /** Self-reported confidence 0..100 (e.g. from flashcard rating) */
  confidence?: number;
  at?: Date;
};

const LEVEL_WEIGHT: Record<MasteryLevel, number> = { none: 0, recall: 0.25, understand: 0.5, apply: 0.75, transfer: 1 };

/** Probability the student still remembers the topic now (forgetting curve). */
export function retention(m: Pick<MasteryState, "stabilityDays" | "lastSuccessAt">, now = new Date()): number {
  if (!m.lastSuccessAt) return 0;
  const days = Math.max(0, (now.getTime() - m.lastSuccessAt.getTime()) / 864e5);
  return Math.exp(-days / Math.max(0.5, m.stabilityDays));
}

export function applyEvent(prev: MasteryState, ev: MasteryEvent): MasteryState {
  const now = ev.at ?? new Date();
  const m: MasteryState = structuredClone(prev);
  const score = Math.max(0, Math.min(1, ev.score));
  const success = score >= 0.6;

  // Spacing effect: success when retention was low strengthens memory more.
  const R = retention(m, now);
  if (success) {
    const gain = 1 + 0.4 + 1.6 * (1 - (m.lastSuccessAt ? R : 0.5)) * score;
    m.stabilityDays = Math.min(365, m.stabilityDays * gain);
    m.lastSuccessAt = now;
    m.failStreak = 0;
  } else {
    m.stabilityDays = Math.max(0.5, m.stabilityDays * 0.6);
    m.failStreak += 1;
  }

  m.recentAccuracy = m.attempts === 0 ? score : 0.7 * m.recentAccuracy + 0.3 * score;
  m.attempts += 1;
  m.correct += score;
  const ls = (m.levelScores[ev.level] ??= { attempts: 0, correct: 0 });
  ls.attempts += 1;
  ls.correct += score;

  if (!success && ev.mistakeType) m.mistakes[ev.mistakeType] = (m.mistakes[ev.mistakeType] ?? 0) + 1;
  if (typeof ev.confidence === "number") {
    m.confidence = m.confidence === 0 ? ev.confidence : 0.7 * m.confidence + 0.3 * ev.confidence;
  }
  m.lastReviewedAt = now;
  m.level = computeLevel(m.levelScores);
  m.understanding = computeUnderstanding(m, now);
  return m;
}

/** Highest level with ≥2 attempts at ≥70% accuracy. A higher level implies the lower ones. */
export function computeLevel(scores: MasteryState["levelScores"]): MasteryLevel {
  let level: MasteryLevel = "none";
  for (const l of LEVELS) {
    const s = scores[l];
    if (s && s.attempts >= 2 && s.correct / s.attempts >= 0.7) level = l;
  }
  return level;
}

export function computeUnderstanding(m: MasteryState, now = new Date()): number {
  if (m.attempts === 0) return 0;
  const evidence = 1 - Math.exp(-m.attempts / 3);
  const raw = 0.5 * m.recentAccuracy + 0.3 * LEVEL_WEIGHT[m.level] + 0.2 * retention(m, now);
  return Math.round(100 * raw * evidence * 10) / 10;
}

/**
 * Adaptive teaching ladder. When the student keeps failing, the approach changes:
 * explain differently → simpler example → guiding question; after success:
 * independent exercise → check understanding → raise difficulty.
 */
export type TeachingStep =
  | "standard"
  | "explain_differently"
  | "simpler_example"
  | "guiding_question"
  | "independent_exercise"
  | "check_understanding"
  | "increase_difficulty";

export const TEACHING_STEP_LABEL: Record<TeachingStep, string> = {
  standard: "הסבר והדגמה",
  explain_differently: "הסבר בדרך אחרת",
  simpler_example: "דוגמה פשוטה יותר",
  guiding_question: "שאלה מנחה",
  independent_exercise: "תרגיל עצמאי",
  check_understanding: "בדיקת הבנה",
  increase_difficulty: "העלאת רמת קושי",
};

export function teachingStep(m: Pick<MasteryState, "failStreak" | "attempts" | "recentAccuracy" | "level">): TeachingStep {
  if (m.failStreak >= 3) return "guiding_question";
  if (m.failStreak === 2) return "simpler_example";
  if (m.failStreak === 1) return "explain_differently";
  if (m.attempts === 0) return "standard";
  if (m.recentAccuracy >= 0.85 && (m.level === "apply" || m.level === "transfer")) return "increase_difficulty";
  if (m.recentAccuracy >= 0.7) return "check_understanding";
  return "independent_exercise";
}

export type Difficulty = "easy" | "medium" | "hard" | "exam";
const DIFFS: Difficulty[] = ["easy", "medium", "hard", "exam"];

/** Picks the next question difficulty from the last few results (adaptive practice). */
export function nextDifficulty(current: Difficulty, recent: boolean[]): Difficulty {
  const i = DIFFS.indexOf(current);
  const last = recent.slice(-3);
  if (last.length >= 2 && last.slice(-2).every(Boolean)) return DIFFS[Math.min(DIFFS.length - 1, i + 1)];
  if (last.length >= 1 && last[last.length - 1] === false && (last.length < 2 || last[last.length - 2] === false))
    return DIFFS[Math.max(0, i - 1)];
  return current;
}

/** Map a flashcard rating to a mastery event. Flashcards only evidence the "recall" level. */
export function cardRatingEvent(rating: 1 | 2 | 3 | 4, at?: Date): MasteryEvent {
  const score = { 1: 0, 2: 0.6, 3: 0.85, 4: 1 }[rating];
  const confidence = { 1: 10, 2: 45, 3: 75, 4: 100 }[rating];
  return { score, level: "recall", confidence, at };
}
