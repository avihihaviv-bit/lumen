import "server-only";
import { and, desc, eq, gte, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { attemptAnswers, exams, quizAttempts, quizQuestions, topics } from "@/db/schema";
import { daysBetween, localDateISO } from "@/lib/dates";
import { retention, teachingStep, TEACHING_STEP_LABEL } from "@/lib/domain/mastery";
import type { CurrentUser } from "../auth";
import { loadTopicsWithMastery } from "../services/plan";
import { levelForPrompt, loadEnglishLevel } from "../services/english-level";

const LEVEL_HE: Record<string, string> = { none: "טרם נבדק", recall: "זוכר", understand: "מבין", apply: "מיישם", transfer: "פותר בעיות חדשות" };
const MISTAKE_HE: Record<string, string> = {
  knowledge: "חוסר ידע",
  misunderstanding: "אי-הבנה",
  calculation: "טעות חישוב",
  careless: "חוסר תשומת לב",
  method: "שיטה שגויה",
  time: "ניהול זמן",
  misread: "קריאה לא נכונה",
};

/**
 * A compact, factual snapshot of the student built from stored data.
 * Given to the tutor/coach so their advice is grounded in real progress.
 */
export async function buildStudentContext(user: CurrentUser, focusTopicId?: string | null): Promise<string> {
  const tz = user.prefs.timezone;
  const today = localDateISO(new Date(), tz);
  const [tps, ex, recent, english] = await Promise.all([
    loadTopicsWithMastery(user.id),
    db.select().from(exams).where(and(eq(exams.userId, user.id), gte(exams.date, today))),
    db
      .select({ isCorrect: attemptAnswers.isCorrect, mistake: attemptAnswers.mistakeType, prompt: quizQuestions.prompt, topicId: quizQuestions.topicId })
      .from(attemptAnswers)
      .innerJoin(quizQuestions, eq(quizQuestions.id, attemptAnswers.questionId))
      .innerJoin(quizAttempts, eq(quizAttempts.id, attemptAnswers.attemptId))
      .where(and(eq(attemptAnswers.userId, user.id), isNotNull(quizAttempts.submittedAt), eq(attemptAnswers.isCorrect, false)))
      .orderBy(desc(quizAttempts.submittedAt))
      .limit(8),
    loadEnglishLevel(user.id),
  ]);
  const now = new Date();
  const lines: string[] = [];
  lines.push(`שם: ${user.name || "לא צוין"}. כיתה: ${user.prefs.grade || "לא צוין"}.`);
  if (user.prefs.learningGoals) lines.push(`יעדים: ${user.prefs.learningGoals}`);
  if (user.prefs.learningStyle) lines.push(`העדפות למידה: ${user.prefs.learningStyle}`);
  lines.push(`יעד יומי: ${user.prefs.dailyGoalMinutes} דקות.`);
  lines.push(levelForPrompt(english));

  if (tps.length) {
    lines.push("\nנושאים (הבנה%, רמה, זיכרון משוער, טעויות ברצף):");
    const bySubject = new Map<string, typeof tps>();
    for (const t of tps) bySubject.set(t.subjectName, [...(bySubject.get(t.subjectName) ?? []), t]);
    for (const [s, list] of bySubject) {
      lines.push(`- ${s}:`);
      for (const t of list.slice(0, 25)) {
        const R = t.attempts ? `${Math.round(retention(t, now) * 100)}%` : "-";
        lines.push(
          `  • ${t.name}: ${t.attempts ? `${Math.round(t.understanding)}%` : "לא תורגל"}, ${LEVEL_HE[t.level]}, זיכרון ${R}${t.failStreak ? `, ${t.failStreak} טעויות ברצף` : ""}${t.dueCards ? `, ${t.dueCards} כרטיסיות לחזרה` : ""}`,
        );
      }
    }
  } else lines.push("עדיין לא הוגדרו מקצועות ונושאים.");

  if (ex.length) {
    lines.push("\nמבחנים קרובים:");
    for (const e of ex.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6)) {
      const names = e.topicIds.map((id) => tps.find((t) => t.id === id)?.name).filter(Boolean);
      lines.push(`- ${e.title} בעוד ${daysBetween(today, e.date)} ימים${names.length ? ` (נושאים: ${names.join(", ")})` : ""}`);
    }
  }
  if (recent.length) {
    lines.push("\nטעויות אחרונות:");
    for (const r of recent) {
      const tn = tps.find((t) => t.id === r.topicId)?.name;
      lines.push(`- ${tn ? `[${tn}] ` : ""}${r.prompt.slice(0, 120)}${r.mistake ? ` — ${MISTAKE_HE[r.mistake] ?? r.mistake}` : ""}`);
    }
  }
  if (focusTopicId) {
    const t = tps.find((x) => x.id === focusTopicId);
    if (t) {
      const step = teachingStep({ failStreak: t.failStreak, attempts: t.attempts, recentAccuracy: t.understanding / 100, level: t.level });
      lines.push(`\nנושא בפוקוס: ${t.name} (${t.subjectName}). שלב הוראה מומלץ לפי הנתונים: ${TEACHING_STEP_LABEL[step]}.`);
      const [row] = await db.select({ description: topics.description }).from(topics).where(eq(topics.id, t.id));
      if (row?.description) lines.push(`תיאור הנושא: ${row.description}`);
    }
  }
  return lines.join("\n");
}

export const TEACHING_PRINCIPLES = `עקרונות הוראה:
- כתוב בעברית ברורה וטבעית, מותאמת לרמת התלמיד. נוסחאות וקוד יכולים להיות באנגלית/LTR.
- המטרה היא הבנה אמיתית וזיכרון ארוך טווח, לא רק תשובה.
- כשלמידה מודרכת עדיפה — אל תחשוף מיד את התשובה המלאה. שאל שאלה מכוונת אחת בכל פעם ותן לתלמיד לנסות.
- הסבר למה תשובה נכונה או שגויה, וזהה תפיסות שגויות במפורש.
- אם התלמיד טועה שוב ושוב: הסבר אחרת, תן דוגמה פשוטה יותר, שאל שאלה מנחה, ואז תרגיל עצמאי ובדיקת הבנה.
- הבחן בין שינון, הבנה, יישום עצמאי ופתרון בעיות חדשות — ובדוק את הרמה הבאה.
- אל תמציא עובדות, מקורות, ציטוטים או מחקרים. אם אינך בטוח — אמור זאת.
- השתמש ב-Markdown קל (כותרות קצרות, רשימות, **הדגשה**). לנוסחאות השתמש בכתיב פשוט כמו x^2.`;
