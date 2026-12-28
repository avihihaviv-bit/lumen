import { relativeDaysHe } from "@/lib/dates";

/**
 * Data-grounded insights. Each insight is derived from concrete stored numbers
 * and carries the evidence used, so nothing is invented.
 */
export type Insight = {
  id: string;
  tone: "positive" | "warning" | "info";
  title: string;
  detail: string;
  href?: string;
};

export type InsightInput = {
  /** accuracy per subject: this week vs previous week (0..1, n = answers) */
  subjectAccuracy: { subjectId: string; name: string; thisWeek: { acc: number; n: number }; lastWeek: { acc: number; n: number } }[];
  minutesThisWeek: number;
  minutesLastWeek: number;
  accuracyThisWeek: { acc: number; n: number };
  accuracyLastWeek: { acc: number; n: number };
  mistakeCounts: { type: string; label: string; count: number }[];
  topicMistakes: { topicName: string; count: number }[];
  upcomingExams: { title: string; days: number; weakTopics: { id: string; name: string; understanding: number }[] }[];
  cardRetention: { thisWeek: { acc: number; n: number } };
  dueCards: number;
  streak: number;
};

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function generateInsights(d: InsightInput): Insight[] {
  const out: Insight[] = [];

  for (const s of d.subjectAccuracy) {
    if (s.thisWeek.n >= 5 && s.lastWeek.n >= 5) {
      const delta = s.thisWeek.acc - s.lastWeek.acc;
      if (delta >= 0.1)
        out.push({
          id: `up-${s.subjectId}`,
          tone: "positive",
          title: `הדיוק שלך ב${s.name} השתפר השבוע`,
          detail: `${pct(s.lastWeek.acc)} → ${pct(s.thisWeek.acc)} (${s.thisWeek.n} תשובות השבוע).`,
        });
      else if (delta <= -0.1)
        out.push({
          id: `down-${s.subjectId}`,
          tone: "warning",
          title: `ירידה בדיוק ב${s.name}`,
          detail: `${pct(s.lastWeek.acc)} → ${pct(s.thisWeek.acc)}. כדאי לחזור לנושאים שבהם נפלו טעויות.`,
          href: `/practice/new?subject=${s.subjectId}&adaptive=1`,
        });
    }
  }

  if (
    d.minutesThisWeek > d.minutesLastWeek * 1.25 &&
    d.minutesLastWeek >= 30 &&
    d.accuracyThisWeek.n >= 8 &&
    d.accuracyLastWeek.n >= 8 &&
    d.accuracyThisWeek.acc - d.accuracyLastWeek.acc < 0.03
  ) {
    out.push({
      id: "time-not-accuracy",
      tone: "info",
      title: "את/ה לומד/ת יותר, אבל הדיוק עוד לא עלה",
      detail: `${d.minutesLastWeek} → ${d.minutesThisWeek} דקות, דיוק ${pct(d.accuracyLastWeek.acc)} → ${pct(d.accuracyThisWeek.acc)}. נסו להחליף קריאה חוזרת בשליפה פעילה ותרגול עצמאי.`,
      href: "/methods",
    });
  }

  const topMistake = [...d.mistakeCounts].sort((a, b) => b.count - a.count)[0];
  if (topMistake && topMistake.count >= 3) {
    out.push({
      id: `mistake-${topMistake.type}`,
      tone: "warning",
      title: `סוג הטעות הנפוץ אצלך: ${topMistake.label}`,
      detail: `${topMistake.count} טעויות מסוג זה ב-30 הימים האחרונים.${mistakeTip(topMistake.type)}`,
    });
  }

  const topTopic = [...d.topicMistakes].sort((a, b) => b.count - a.count)[0];
  if (topTopic && topTopic.count >= 3) {
    out.push({
      id: `topic-mistakes-${topTopic.topicName}`,
      tone: "warning",
      title: `את/ה חוזר/ת על טעויות ב"${topTopic.topicName}"`,
      detail: `${topTopic.count} תשובות שגויות בנושא ב-30 הימים האחרונים.`,
    });
  }

  for (const e of d.upcomingExams) {
    if (e.days <= 14 && e.weakTopics.length) {
      const names = e.weakTopics.slice(0, 3).map((t) => `${t.name} (${Math.round(t.understanding)}%)`);
      out.push({
        id: `exam-${e.title}`,
        tone: "warning",
        title: `לפני "${e.title}" (${relativeDaysHe(e.days)}) כדאי לחזור על ${e.weakTopics.length > 1 ? `${Math.min(3, e.weakTopics.length)} נושאים` : "נושא אחד"}`,
        detail: names.join(" · "),
        href: e.weakTopics[0] ? `/practice/new?topic=${e.weakTopics[0].id}&adaptive=1` : undefined,
      });
    }
  }

  if (d.cardRetention.thisWeek.n >= 20) {
    const acc = d.cardRetention.thisWeek.acc;
    out.push({
      id: "retention",
      tone: acc >= 0.85 ? "positive" : acc < 0.7 ? "warning" : "info",
      title: `שימור כרטיסיות השבוע: ${pct(acc)}`,
      detail:
        acc >= 0.85
          ? "הזיכרון ארוך הטווח שלך עובד היטב."
          : acc < 0.7
            ? "הרבה כרטיסיות נשכחות. כדאי לחזור כל יום בזמן ולא לצבור חוב."
            : `${d.cardRetention.thisWeek.n} חזרות השבוע.`,
    });
  }

  if (d.dueCards >= 50) {
    out.push({
      id: "card-debt",
      tone: "info",
      title: `${d.dueCards} כרטיסיות ממתינות לחזרה`,
      detail: "חלוקה לכמה מפגשים קצרים לאורך היום יעילה יותר ממפגש ארוך אחד.",
      href: "/flashcards/review",
    });
  }

  if (d.streak >= 3) {
    out.push({ id: "streak", tone: "positive", title: `${d.streak} ימי למידה ברצף`, detail: "עקביות היא המנבא הטוב ביותר להצלחה." });
  }

  return out;
}

function mistakeTip(type: string): string {
  switch (type) {
    case "calculation":
      return " טיפ: בדקו כל שלב חישוב והעריכו את גודל התוצאה לפני שממשיכים.";
    case "careless":
      return " טיפ: האטו, סמנו את מה שנשאל וקראו שוב לפני שליחה.";
    case "misread":
      return " טיפ: סמנו בשאלה את המילים החשובות (\"לא\", \"הכי\", יחידות).";
    case "knowledge":
      return " טיפ: חזרו על החומר עם כרטיסיות ושליפה פעילה.";
    case "misunderstanding":
      return " טיפ: נסו להסביר את המושג במילים שלכם (פיינמן) כדי לאתר את הפער.";
    case "method":
      return " טיפ: אחרי כל טעות, כתבו איזו שיטה הייתה נכונה ולמה.";
    case "time":
      return " טיפ: תרגלו עם טיימר ודלגו על שאלה תקועה כדי לחזור אליה.";
    default:
      return "";
  }
}
