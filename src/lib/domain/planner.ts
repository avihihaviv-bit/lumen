/**
 * Adaptive daily planner. Pure and deterministic: given a snapshot of the
 * student's situation it returns a realistic, prioritized plan where every
 * item carries human-readable reasons.
 */
import type { PlanItem } from "@/db/schema";
import { daysBetween, relativeDaysHe } from "@/lib/dates";
import { chooseMethod, type MethodKey, type SubjectKind, type MethodContext } from "./methods";
import { retention, type MasteryLevel } from "./mastery";

export type PlannerTopic = {
  id: string;
  name: string;
  subjectId: string;
  subjectName: string;
  subjectKind: SubjectKind;
  difficulty: number; // 1..5
  understanding: number;
  attempts: number;
  level: MasteryLevel;
  failStreak: number;
  stabilityDays: number;
  lastSuccessAt: Date | null;
  dueCards: number;
};

export type PlannerExam = { id: string; title: string; date: string; subjectId: string | null; topicIds: string[] };
export type PlannerTask = {
  id: string;
  title: string;
  dueDate: string | null;
  priority: number;
  estimatedMinutes: number;
  size: "big" | "medium" | "small";
};

export type PlannerInput = {
  today: string;
  budgetMinutes: number;
  topics: PlannerTopic[];
  exams: PlannerExam[];
  tasks: PlannerTask[];
  dueCardsTotal: number;
  /** minutes already studied today (plan regenerations account for it) */
  studiedToday?: number;
  effectiveness?: MethodContext["effectiveness"];
  now?: Date;
};

export type PlannerOutput = { items: PlanItem[]; budgetMinutes: number; summary: string; topicScores: ScoredTopic[] };

export type ScoredTopic = { topic: PlannerTopic; score: number; reasons: string[]; examInDays: number | null };

const METHOD_TO_KIND: Record<MethodKey, PlanItem["kind"]> = {
  active_recall: "recall",
  spaced_repetition: "recall",
  blurting: "blurting",
  feynman: "feynman",
  cornell: "learn",
  practice: "practice",
  mixed_practice: "practice",
  error_analysis: "practice",
  timeline: "learn",
  reading: "learn",
};

const METHOD_TITLE: Record<MethodKey, string> = {
  active_recall: "שליפה פעילה",
  spaced_repetition: "חזרה מרווחת",
  blurting: "Blurting",
  feynman: "הסבר בשיטת פיינמן",
  cornell: "למידה + סיכום קורנל",
  practice: "תרגול",
  mixed_practice: "תרגול מעורב ברמת מבחן",
  error_analysis: "ניתוח טעויות ותרגול ממוקד",
  timeline: "בניית ציר זמן",
  reading: "קריאה והבנה",
};

export function hrefFor(kind: PlanItem["kind"], method: MethodKey | string, topicId?: string | null, subjectId?: string | null, examTopicIds: string[] = []): string {
  const q = topicId ? `topic=${topicId}` : subjectId ? `subject=${subjectId}` : "";
  switch (kind) {
    case "review_cards":
      return `/flashcards/review${q ? `?${q}` : ""}`;
    case "practice":
      return `/practice/new?${q ? `${q}&` : ""}adaptive=1${method === "mixed_practice" ? "&difficulty=exam" : ""}`;
    case "exam_prep":
      return `/practice/new?mode=exam${subjectId ? `&subject=${subjectId}` : ""}${examTopicIds.length ? `&topics=${examTopicIds.slice(0, 30).join(",")}` : ""}`;
    case "blurting":
      return `/methods/blurting${q ? `?${q}` : ""}`;
    case "feynman":
      return `/methods/feynman${q ? `?${q}` : ""}`;
    case "recall":
      return `/methods/recall${q ? `?${q}` : ""}`;
    case "learn":
      return method === "cornell" ? `/methods/cornell${q ? `?${q}` : ""}` : `/tutor?${q ? `${q}&` : ""}mode=steps`;
    case "task":
      return `/schedule?tab=tasks`;
  }
}

export function scoreTopics(input: PlannerInput): ScoredTopic[] {
  const now = input.now ?? new Date();
  return input.topics
    .map((t) => {
      const reasons: string[] = [];
      let score = 0;

      // Exam urgency (topic explicitly in exam, or exam covers the whole subject)
      let examInDays: number | null = null;
      let examTitle = "";
      for (const e of input.exams) {
        const covers = e.topicIds.length ? e.topicIds.includes(t.id) : e.subjectId === t.subjectId;
        if (!covers) continue;
        const d = daysBetween(input.today, e.date);
        if (d < 0) continue;
        if (examInDays === null || d < examInDays) {
          examInDays = d;
          examTitle = e.title;
        }
      }
      if (examInDays !== null && examInDays <= 30) {
        const urgency = 1 / (1 + examInDays / 4);
        score += 3 * urgency;
        reasons.push(`${examTitle} ${relativeDaysHe(examInDays)}`);
      }

      // Weakness
      const weakness = 1 - t.understanding / 100;
      score += 1.6 * weakness;
      if (t.attempts > 0 && t.understanding < 50) reasons.push(`רמת הבנה נמוכה (${Math.round(t.understanding)}%)`);
      if (t.attempts === 0) reasons.push("טרם תורגל");

      // Forgetting risk
      const R = retention(t, now);
      if (t.lastSuccessAt) {
        const forget = 1 - R;
        score += 1.4 * forget;
        const days = Math.floor((now.getTime() - t.lastSuccessAt.getTime()) / 864e5);
        if (forget > 0.5) reasons.push(`סיכון שכחה גבוה — הצלחה אחרונה ${relativeDaysHe(-days)}`);
      }

      // Difficulty and repeated failures
      score += 0.25 * (t.difficulty / 5);
      if (t.failStreak >= 2) {
        score += 0.8;
        reasons.push(`${t.failStreak} טעויות ברצף`);
      }

      // Well mastered and fresh → deprioritize
      if (t.understanding >= 85 && R > 0.85) score *= 0.4;

      return { topic: t, score, reasons, examInDays };
    })
    .sort((a, b) => b.score - a.score);
}

const dueText = (d: number) => (d === 0 ? "להגשה היום" : d === 1 ? "להגשה מחר" : d === 2 ? "להגשה בעוד יומיים" : d === -1 ? "באיחור של יום" : d === -2 ? "באיחור של יומיים" : `באיחור של ${-d} ימים`);

export function generatePlan(input: PlannerInput): PlannerOutput {
  const items: PlanItem[] = [];
  const budget = Math.max(0, input.budgetMinutes - (input.studiedToday ?? 0));
  let remaining = budget;
  let seq = 0;
  const nid = () => `p${++seq}`;

  const isRestDay = input.budgetMinutes === 0;

  // 1. Due flashcards — short, high value, keeps memory alive.
  if (input.dueCardsTotal > 0) {
    const minutes = Math.min(isRestDay ? 10 : 25, Math.max(5, Math.ceil(input.dueCardsTotal * 0.5)));
    items.push({
      id: nid(),
      kind: "review_cards",
      title: input.dueCardsTotal === 1 ? "חזרה על כרטיסייה אחת" : `חזרה על ${input.dueCardsTotal} כרטיסיות`,
      minutes,
      method: "spaced_repetition",
      reasons: ["כרטיסיות שהגיע זמן החזרה שלהן — חזרה בזמן הנכון מונעת שכחה"],
      size: "small",
      priority: 1,
      href: hrefFor("review_cards", "spaced_repetition"),
    });
    remaining -= minutes;
  }

  if (isRestDay) {
    // Homework due today or late doesn't wait for a day off.
    const must = input.tasks.filter((t) => t.dueDate && daysBetween(input.today, t.dueDate) <= 0).sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : 1) || a.priority - b.priority);
    for (const t of must)
      items.push({
        id: nid(),
        kind: "task",
        title: t.title,
        minutes: t.estimatedMinutes,
        taskId: t.id,
        method: "general",
        reasons: [dueText(daysBetween(input.today, t.dueDate!))],
        size: t.size,
        priority: t.priority,
        href: hrefFor("task", "general"),
      });
    return {
      items,
      budgetMinutes: 0,
      summary: must.length
        ? `יום מנוחה לפי הזמינות שלך, אבל ${must.length === 1 ? "יש משימה אחת שלא יכולה" : `יש ${must.length} משימות שלא יכולות`} לחכות.`
        : items.length
        ? "יום מנוחה לפי הזמינות שלך — רק חזרה קצרה על כרטיסיות כדי לשמור על הזיכרון."
        : "יום מנוחה לפי הזמינות שלך. מנוחה היא חלק מלמידה טובה.",
      topicScores: [],
    };
  }

  // 2. Urgent tasks (overdue or due within 2 days).
  const urgentTasks = input.tasks
    .filter((t) => t.dueDate && daysBetween(input.today, t.dueDate) <= 2)
    .sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : 1) || a.priority - b.priority);
  for (const t of urgentTasks) {
    const d = daysBetween(input.today, t.dueDate!);
    // What has to be handed in today is always on the list, also when the time is short.
    if (remaining < 10 && items.length > 0 && d !== 0) continue;
    const minutes = Math.min(t.estimatedMinutes, Math.max(10, remaining));
    items.push({
      id: nid(),
      kind: "task",
      title: t.title,
      minutes,
      taskId: t.id,
      method: "general",
      reasons: [dueText(d)],
      size: t.size,
      priority: t.priority,
      href: hrefFor("task", "general"),
    });
    remaining -= minutes;
  }

  // 3. Exam simulation when an exam is ≤3 days away.
  const nextExam = [...input.exams]
    .map((e) => ({ e, d: daysBetween(input.today, e.date) }))
    .filter((x) => x.d >= 0 && x.d <= 3)
    .sort((a, b) => a.d - b.d)[0];
  if (nextExam && remaining >= 30) {
    const minutes = Math.min(45, remaining);
    items.push({
      id: nid(),
      kind: "exam_prep",
      title: `סימולציית מבחן: ${nextExam.e.title}`,
      minutes,
      subjectId: nextExam.e.subjectId,
      method: "mixed_practice",
      reasons: [`המבחן ${relativeDaysHe(nextExam.d)} — תרגול בתנאי מבחן מגלה פערים אחרונים`],
      size: "big",
      priority: 1,
      href: hrefFor("exam_prep", "mixed_practice", null, nextExam.e.subjectId, nextExam.e.topicIds),
    });
    remaining -= minutes;
  }

  // 4. Topic sessions by priority score.
  const scored = scoreTopics(input);
  const MAX_TOPIC_ITEMS = 4;
  let topicItems = 0;
  for (const s of scored) {
    if (remaining < 15 || topicItems >= MAX_TOPIC_ITEMS) break;
    if (s.score < 0.5 && topicItems > 0) break;
    const t = s.topic;
    const choice = chooseMethod({
      kind: t.subjectKind,
      understanding: t.understanding,
      level: t.level,
      retention: retention(t, input.now),
      failStreak: t.failStreak,
      attempts: t.attempts,
      examInDays: s.examInDays,
      effectiveness: input.effectiveness,
    });
    const kind = METHOD_TO_KIND[choice.method];
    const ideal = topicItems === 0 ? 35 : 25;
    const minutes = Math.max(15, Math.min(ideal, remaining));
    items.push({
      id: nid(),
      kind,
      title: `${METHOD_TITLE[choice.method]}: ${t.name}`,
      minutes,
      topicId: t.id,
      subjectId: t.subjectId,
      method: choice.method,
      reasons: [...s.reasons, choice.reason].filter(Boolean),
      size: "medium",
      priority: s.score > 2.5 ? 1 : s.score > 1.2 ? 2 : 3,
      href: hrefFor(kind, choice.method, t.id, t.subjectId),
    });
    remaining -= minutes;
    topicItems++;
  }

  // 5. Remaining non-urgent tasks if time allows.
  for (const t of input.tasks.filter((x) => !urgentTasks.includes(x)).sort((a, b) => a.priority - b.priority)) {
    if (remaining < Math.min(15, t.estimatedMinutes)) continue;
    const minutes = Math.min(t.estimatedMinutes, remaining);
    items.push({
      id: nid(),
      kind: "task",
      title: t.title,
      minutes,
      taskId: t.id,
      method: "general",
      reasons: t.dueDate ? [`להגשה בעוד ${daysBetween(input.today, t.dueDate)} ימים — התקדמות מוקדמת מורידה לחץ`] : ["משימה פתוחה"],
      size: t.size,
      priority: t.priority,
      href: hrefFor("task", "general"),
    });
    remaining -= minutes;
  }

  assign135(items);

  const used = items.reduce((a, i) => a + i.minutes, 0);
  const summary = buildSummary(items, budget, used, scored, input);
  return { items, budgetMinutes: budget, summary, topicScores: scored };
}

/** 1-3-5 structure: one big, up to three medium, the rest small — a lens, not a quota. */
function assign135(items: PlanItem[]) {
  const sorted = [...items].sort((a, b) => b.minutes - a.minutes || a.priority - b.priority);
  let big = 0;
  let medium = 0;
  for (const it of sorted) {
    if (big < 1 && it.minutes >= 30) {
      it.size = "big";
      big++;
    } else if (medium < 3 && it.minutes >= 15) {
      it.size = "medium";
      medium++;
    } else it.size = "small";
  }
}

function buildSummary(items: PlanItem[], budget: number, used: number, scored: ScoredTopic[], input: PlannerInput): string {
  if (!items.length) {
    if (!input.topics.length) return "עדיין אין מקצועות ונושאים. הוסיפו אותם ואבנה תוכנית מותאמת.";
    if (budget <= 0) return "השלמת את זמן הלמידה שתכננת להיום. כל הכבוד!";
    return "אין כרגע משהו דחוף. זה זמן טוב ללמוד נושא חדש או לתרגל לפי בחירה.";
  }
  const parts: string[] = [used > budget ? `תוכנית של ${used} דקות, קצת יותר מ-${budget} הדקות שתכננת להיום, כי יש דברים שלא יכולים לחכות.` : `תוכנית של ${used} דקות מתוך ${budget} הזמינות לך היום.`];
  const top = scored[0];
  if (top && top.reasons.length) parts.push(`העדיפות העליונה: ${top.topic.name} (${top.reasons[0]}).`);
  if (input.dueCardsTotal > 0) parts.push("מתחילים בחזרה קצרה על כרטיסיות כדי לחמם את הזיכרון.");
  if (used < budget - 15) parts.push("השארתי זמן פנוי — עדיף תוכנית שמסיימים מאשר תוכנית עמוסה מדי.");
  return parts.join(" ");
}
