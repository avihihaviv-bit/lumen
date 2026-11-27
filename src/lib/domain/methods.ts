/**
 * Learning methods engine: chooses a technique per subject + topic state,
 * and nudges toward methods that have measurably worked for this student.
 */
import type { MasteryLevel } from "./mastery";

export type MethodKey =
  | "active_recall"
  | "spaced_repetition"
  | "blurting"
  | "feynman"
  | "cornell"
  | "practice"
  | "mixed_practice"
  | "error_analysis"
  | "timeline"
  | "reading";

export type SubjectKind =
  | "math"
  | "english"
  | "history"
  | "biology"
  | "physics"
  | "chemistry"
  | "language"
  | "literature"
  | "other";

/** Method profiles per subject — ordered by general suitability. */
export const SUBJECT_PROFILES: Record<SubjectKind, { methods: MethodKey[]; why: string }> = {
  math: {
    methods: ["practice", "error_analysis", "mixed_practice", "active_recall"],
    why: "במתמטיקה הבנה נבנית מפתרון עצמאי של תרגילים, ניתוח טעויות ותרגול מעורב.",
  },
  physics: {
    methods: ["feynman", "practice", "active_recall", "mixed_practice"],
    why: "בפיזיקה צריך גם הבנה מושגית (פיינמן) וגם יישום בחישובים.",
  },
  chemistry: {
    methods: ["active_recall", "practice", "feynman", "spaced_repetition"],
    why: "בכימיה משלבים שינון מושגים בחזרה מרווחת עם תרגול חישובים.",
  },
  history: {
    methods: ["blurting", "feynman", "active_recall", "timeline"],
    why: "בהיסטוריה שליפה חופשית (Blurting), הסבר במילים שלך וצירי זמן בונים זיכרון מקושר.",
  },
  biology: {
    methods: ["active_recall", "spaced_repetition", "feynman", "practice"],
    why: "בביולוגיה הרבה מושגים ותהליכים — כרטיסיות, הסברים ושאלות תרגול.",
  },
  english: {
    methods: ["spaced_repetition", "practice", "reading", "active_recall"],
    why: "באנגלית אוצר מילים נשמר בחזרה מרווחת, ודקדוק נבנה בתרגול וקריאה.",
  },
  language: {
    methods: ["spaced_repetition", "practice", "reading", "active_recall"],
    why: "בלימוד שפה: אוצר מילים בחזרה מרווחת, דקדוק בתרגול, קריאה והבעה.",
  },
  literature: {
    methods: ["feynman", "blurting", "cornell", "active_recall"],
    why: "בספרות חשוב לנסח רעיונות במילים שלך ולזכור ציטוטים ומוטיבים.",
  },
  other: {
    methods: ["active_recall", "blurting", "feynman", "spaced_repetition"],
    why: "שליפה פעילה וחזרה מרווחת הן השיטות המבוססות ביותר מחקרית לזיכרון ארוך טווח.",
  },
};

export type MethodContext = {
  kind: SubjectKind;
  understanding: number; // 0..100
  level: MasteryLevel;
  retention: number; // 0..1
  failStreak: number;
  attempts: number;
  examInDays: number | null;
  /** Average outcome (0..1) per method for this student, with sample size */
  effectiveness?: Partial<Record<MethodKey, { avg: number; n: number }>>;
};

export type MethodChoice = { method: MethodKey; reason: string };

const CONCEPTUAL: SubjectKind[] = ["history", "biology", "literature", "physics", "chemistry", "other"];

export function chooseMethod(ctx: MethodContext): MethodChoice {
  const profile = SUBJECT_PROFILES[ctx.kind] ?? SUBJECT_PROFILES.other;
  const isMathy = ctx.kind === "math" || ctx.kind === "physics" || ctx.kind === "chemistry";

  // 1. Repeated failure → change approach.
  if (ctx.failStreak >= 2) {
    return isMathy
      ? { method: "error_analysis", reason: `${ctx.failStreak} טעויות ברצף — ננתח את הטעויות לפני שממשיכים לתרגל.` }
      : { method: "feynman", reason: `${ctx.failStreak} טעויות ברצף — ננסה להסביר את הנושא במילים פשוטות כדי לאתר פערים.` };
  }
  // 2. Never practiced / very low understanding → learn first.
  if (ctx.attempts === 0 || ctx.understanding < 25) {
    if (CONCEPTUAL.includes(ctx.kind) && ctx.kind !== "physics")
      return { method: "cornell", reason: "נושא חדש או לא מבוסס — נתחיל בלמידה מסודרת עם סיכום קורנל." };
    return {
      method: isMathy ? "practice" : "active_recall",
      reason: isMathy
        ? "נושא חדש — נתחיל מדוגמאות פתורות ותרגילים קלים בהדרגה."
        : "נושא חדש — נבנה בסיס עם שאלות שליפה קצרות.",
    };
  }
  // 3. Exam soon and decent understanding → exam-style mixed practice.
  if (ctx.examInDays !== null && ctx.examInDays <= 5 && ctx.understanding >= 55) {
    return { method: "mixed_practice", reason: `מבחן בעוד ${ctx.examInDays} ימים — תרגול מעורב ברמת מבחן.` };
  }
  // 4. Understood but fading → retrieval.
  if (ctx.understanding >= 60 && ctx.retention < 0.6) {
    const m: MethodKey = ctx.kind === "history" || ctx.kind === "literature" ? "blurting" : "active_recall";
    return { method: m, reason: "הנושא הובן בעבר אבל סיכון השכחה עולה — שליפה מהזיכרון תחזק אותו." };
  }
  // 5. Stuck at memorizing → push to understanding.
  if (ctx.level === "recall" && !isMathy) {
    return { method: "feynman", reason: "את/ה זוכר/ת את העובדות — עכשיו נבדוק הבנה עמוקה עם טכניקת פיינמן." };
  }
  if ((ctx.level === "understand" || ctx.level === "recall") && isMathy) {
    return { method: "practice", reason: "מבינים את הרעיון — הזמן ליישם אותו בתרגילים עצמאיים." };
  }

  // 6. Prefer a method that has proven effective for this student (≥3 samples).
  const proven = profile.methods
    .map((m) => ({ m, e: ctx.effectiveness?.[m] }))
    .filter((x) => x.e && x.e.n >= 3)
    .sort((a, b) => b.e!.avg - a.e!.avg)[0];
  if (proven && proven.e!.avg >= 0.65) {
    return {
      method: proven.m,
      reason: `השיטה הזו הניבה אצלך ${Math.round(proven.e!.avg * 100)}% הצלחה ב-${proven.e!.n} מפגשים.`,
    };
  }
  return { method: profile.methods[0], reason: profile.why };
}
