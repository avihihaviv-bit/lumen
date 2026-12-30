/** XP, levels, streaks, achievements and weekly challenges. */

export const XP_RULES = {
  studyPerMinute: 1,
  studySessionCap: 120,
  cardReview: 2,
  correctAnswer: 5,
  quizCompleted: 20,
  scoreImproved: 30,
  masteryApply: 50,
  masteryTransfer: 100,
  dailyGoal: 25,
  methodSession: 15,
  learningBreak: 5,
  learningBreaksPerDay: 6,
  weeklyChallenge: 60,
  research: 20,
  trickLearned: 15,
  /** Writing in a notebook: the first words on a page, and then every 20 words. */
  notebookWriting: 5,
  notebookWritingPerDay: 10,
} as const;

/** How many times writing on a page has earned XP by this many words: at 5 words, and then at 20, 40, 60… */
export const writingSteps = (words: number) => (words < 5 ? 0 : 1 + Math.floor(words / 20));

/** Total XP required to reach `level` (level 1 = 0 XP). */
export function xpForLevel(level: number): number {
  return 50 * (level - 1) * level;
}

export function levelFromXp(xp: number) {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const base = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, current: xp - base, needed: next - base, progress: (xp - base) / (next - base) };
}

export const LEVEL_TITLES = [
  "מתחיל/ה",
  "סקרן/ית",
  "לומד/ת",
  "מתמיד/ה",
  "חוקר/ת",
  "מומחה/ית צעיר/ה",
  "אלוף/ת למידה",
  "מאסטר",
];
export const levelTitle = (level: number) => LEVEL_TITLES[Math.min(LEVEL_TITLES.length - 1, Math.floor((level - 1) / 3))];

/**
 * Streak with built-in grace: one missed day in any rolling 7-day window is
 * forgiven, so a single off day never resets progress.
 * `activeDays` are YYYY-MM-DD strings, `today` likewise.
 */
export function computeStreak(activeDays: Set<string>, today: string): { current: number; graceUsed: boolean; best: number } {
  const dayMs = 864e5;
  const toISO = (t: number) => new Date(t).toISOString().slice(0, 10);
  const t0 = Date.parse(today + "T12:00:00Z");

  const walk = (startT: number) => {
    let streak = 0;
    let lastGrace = -Infinity; // index of last forgiven day
    let graceUsed = false;
    for (let i = 0; i < 3650; i++) {
      const iso = toISO(startT - i * dayMs);
      if (activeDays.has(iso)) {
        streak++;
        continue;
      }
      // allow one gap per 7 days, and never at the very start of the walk
      if (streak > 0 && i - lastGrace >= 7 && activeDays.has(toISO(startT - (i + 1) * dayMs))) {
        lastGrace = i;
        graceUsed = true;
        continue;
      }
      break;
    }
    return { streak, graceUsed };
  };

  // Today not yet active shouldn't break the streak — count from yesterday.
  const fromToday = activeDays.has(today) ? walk(t0) : walk(t0 - dayMs);

  // best streak (simple scan without grace for transparency)
  const sorted = [...activeDays].sort();
  let best = 0;
  let run = 0;
  let prev = -Infinity;
  for (const d of sorted) {
    const t = Date.parse(d + "T12:00:00Z");
    run = t - prev === dayMs ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  return { current: fromToday.streak, graceUsed: fromToday.graceUsed, best: Math.max(best, fromToday.streak) };
}

export type StatsSnapshot = {
  totalStudyMinutes: number;
  sessions: number;
  reviews: number;
  quizzesCompleted: number;
  perfectQuizzes: number;
  examSimulations: number;
  streak: number;
  topicsApply: number;
  topicsTransfer: number;
  bestImprovement: number; // percentage points
  methodsUsed: number;
  researchCount: number;
  tricksLearned: number;
  learningBreaks: number;
};

export type AchievementDef = {
  key: string;
  title: string;
  description: string;
  icon: string; // lucide icon name
  category: "study" | "cards" | "quiz" | "mastery" | "consistency" | "explore";
  target: number;
  progress: (s: StatsSnapshot) => number;
};

export const ACHIEVEMENTS: AchievementDef[] = [
  { key: "first_session", title: "צעד ראשון", description: "השלמת מפגש למידה ראשון", icon: "Footprints", category: "study", target: 1, progress: (s) => s.sessions },
  { key: "study_5h", title: "5 שעות למידה", description: "צברת 5 שעות למידה", icon: "Clock", category: "study", target: 300, progress: (s) => s.totalStudyMinutes },
  { key: "study_25h", title: "25 שעות למידה", description: "צברת 25 שעות למידה", icon: "Hourglass", category: "study", target: 1500, progress: (s) => s.totalStudyMinutes },
  { key: "cards_100", title: "100 חזרות", description: "100 חזרות על כרטיסיות", icon: "Layers", category: "cards", target: 100, progress: (s) => s.reviews },
  { key: "cards_1000", title: "זיכרון של פיל", description: "1,000 חזרות על כרטיסיות", icon: "Brain", category: "cards", target: 1000, progress: (s) => s.reviews },
  { key: "quiz_first", title: "בוחן ראשון", description: "השלמת בוחן ראשון", icon: "ClipboardCheck", category: "quiz", target: 1, progress: (s) => s.quizzesCompleted },
  { key: "quiz_25", title: "מתאמן/ת קבוע/ה", description: "השלמת 25 בחנים", icon: "Target", category: "quiz", target: 25, progress: (s) => s.quizzesCompleted },
  { key: "quiz_perfect", title: "ציון מושלם", description: "100% בבוחן של 5 שאלות ומעלה", icon: "Star", category: "quiz", target: 1, progress: (s) => s.perfectQuizzes },
  { key: "exam_sim", title: "תנאי מבחן", description: "השלמת סימולציית מבחן", icon: "Timer", category: "quiz", target: 1, progress: (s) => s.examSimulations },
  { key: "improver", title: "בשיפור", description: "שיפור של 15 נקודות לפחות בין ניסיונות", icon: "TrendingUp", category: "quiz", target: 15, progress: (s) => s.bestImprovement },
  { key: "streak_3", title: "רצף של 3", description: "3 ימי למידה ברצף", icon: "Flame", category: "consistency", target: 3, progress: (s) => s.streak },
  { key: "streak_7", title: "שבוע שלם", description: "7 ימי למידה ברצף", icon: "Flame", category: "consistency", target: 7, progress: (s) => s.streak },
  { key: "streak_30", title: "הרגל של אלופים", description: "30 ימי למידה ברצף", icon: "Trophy", category: "consistency", target: 30, progress: (s) => s.streak },
  { key: "mastery_apply", title: "מיישם/ת", description: "הגעת לרמת יישום בנושא", icon: "Lightbulb", category: "mastery", target: 1, progress: (s) => s.topicsApply },
  { key: "mastery_5", title: "שליטה רחבה", description: "רמת יישום ב-5 נושאים", icon: "GraduationCap", category: "mastery", target: 5, progress: (s) => s.topicsApply },
  { key: "mastery_transfer", title: "חשיבה עצמאית", description: "פתרון בעיות חדשות בנושא", icon: "Sparkles", category: "mastery", target: 1, progress: (s) => s.topicsTransfer },
  { key: "methods_3", title: "חוקר/ת שיטות", description: "ניסית 3 שיטות למידה שונות", icon: "FlaskConical", category: "explore", target: 3, progress: (s) => s.methodsUsed },
  { key: "researcher", title: "חוקר/ת", description: "יצרת שיעור במרכז המחקר", icon: "Search", category: "explore", target: 1, progress: (s) => s.researchCount },
  { key: "tricks_5", title: "קוסם/ת מספרים", description: "למדת 5 טריקים מתמטיים", icon: "Wand2", category: "explore", target: 5, progress: (s) => s.tricksLearned },
  { key: "breaks_10", title: "גלילה חכמה", description: "10 הפסקות למידה במקום גלילה", icon: "Smartphone", category: "consistency", target: 10, progress: (s) => s.learningBreaks },
];

export function unlockedKeys(s: StatsSnapshot): string[] {
  return ACHIEVEMENTS.filter((a) => a.progress(s) >= a.target).map((a) => a.key);
}

export type WeeklyStats = { minutes: number; reviews: number; quizzes: number; activeDays: number };
export type ChallengeDef = { key: string; title: string; target: number; unit: string; value: (w: WeeklyStats) => number };

export const WEEKLY_CHALLENGES: ChallengeDef[] = [
  { key: "minutes", title: "ללמוד 150 דקות השבוע", target: 150, unit: "דק׳", value: (w) => w.minutes },
  { key: "reviews", title: "80 חזרות על כרטיסיות", target: 80, unit: "חזרות", value: (w) => w.reviews },
  { key: "quizzes", title: "להשלים 3 בחנים", target: 3, unit: "בחנים", value: (w) => w.quizzes },
  { key: "days", title: "ללמוד ב-4 ימים שונים", target: 4, unit: "ימים", value: (w) => w.activeDays },
];
