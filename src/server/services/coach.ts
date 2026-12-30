import { relativeDaysHe } from "@/lib/dates";
import "server-only";
import type { CurrentUser } from "../auth";
import { buildPlannerInput, getTodayPlan } from "./plan";
import { getAnalytics } from "./analytics";
import { hrefFor, scoreTopics } from "@/lib/domain/planner";
import { retention, teachingStep, TEACHING_STEP_LABEL } from "@/lib/domain/mastery";
import { chooseMethod } from "@/lib/domain/methods";
import { he } from "@/i18n/he";

export type CoachAnswer = { id: string; question: string; answer: string; evidence: string[]; href?: string; hrefLabel?: string };

/**
 * Deterministic, data-grounded answers to the coach's core questions.
 * They work without any AI provider and always cite the numbers they rely on.
 */
export async function coachAnswers(user: CurrentUser): Promise<{ answers: CoachAnswer[]; ranking: ReturnType<typeof scoreTopics>; struggling: { name: string; step: string; method: string; reason: string; id: string }[] }> {
  const [input, plan, a] = await Promise.all([buildPlannerInput(user), getTodayPlan(user), getAnalytics(user)]);
  const ranking = scoreTopics(input);
  const now = new Date();
  const practiced = input.topics.filter((t) => t.attempts > 0);
  const out: CoachAnswer[] = [];

  // 1. What should I study today?
  const open = plan.items.filter((i) => !i.done);
  out.push({
    id: "today",
    question: "מה כדאי לי ללמוד היום?",
    answer: open.length
      ? `${open[0].title} (${open[0].minutes} דק׳) — ${open[0].reasons[0] ?? ""}. ${open.length > 1 ? `אחר כך: ${open.slice(1, 3).map((i) => i.title).join(", ")}.` : ""}`
      : plan.items.length
        ? "סיימת את כל התוכנית של היום! אפשר לנוח, או לתרגל נושא לבחירה."
        : plan.summary,
    evidence: [`זמן זמין היום: ${input.budgetMinutes} דק׳`, `${input.dueCardsTotal} כרטיסיות לחזרה`, `${input.exams.length} מבחנים קרובים`],
    href: open[0]?.href,
    hrefLabel: open[0] ? "להתחיל" : undefined,
  });

  // 2. What am I weakest at?
  const weakest = [...practiced].sort((x, y) => x.understanding - y.understanding).slice(0, 3);
  out.push({
    id: "weakest",
    question: "במה אני הכי חלש/ה?",
    answer: weakest.length
      ? `הנושאים עם רמת ההבנה הנמוכה ביותר: ${weakest.map((t) => `${t.name} (${Math.round(t.understanding)}%)`).join(", ")}.`
      : "עדיין אין מספיק תרגולים כדי לזהות חולשות. אחרי 2-3 תרגולים בכל נושא התמונה תתבהר.",
    evidence: weakest.map((t) => `${t.name}: ${t.attempts} ניסיונות, רמה: ${he.levels[t.level]}${t.failStreak ? `, ${t.failStreak} טעויות ברצף` : ""}`),
    href: weakest[0] ? `/practice/new?topic=${weakest[0].id}&adaptive=1` : "/practice/new",
    hrefLabel: "לתרגל",
  });

  // 3. Am I ready for my next exam?
  const next = [...a.readiness].sort((x, y) => x.days - y.days)[0];
  const nextExam = next && input.exams.find((e) => e.id === next.id);
  out.push({
    id: "ready",
    question: "האם אני מוכן/ה למבחן הבא?",
    answer: next
      ? `${next.title} (${relativeDaysHe(next.days)}): ${next.topics ? "" : "למבחן הזה עוד אין נושאים, ולכן אי אפשר להעריך מוכנות. הוסיפו נושאים למבחן או למקצוע שלו."}${!next.topics ? "" : `מוכנות משוערת ${next.readiness}%. ${next.untested ? `${next.untested} מתוך ${next.topics} הנושאים עדיין לא נבדקו — זה הסיכון הגדול ביותר. ` : ""}${next.readiness >= 75 ? "מצב טוב — המשיכו בתרגול בתנאי מבחן." : next.readiness >= 50 ? `כדאי להתמקד ב: ${next.weakest.join(", ")}.` : `יש פערים משמעותיים. התחילו מ: ${next.weakest.join(", ")}.`}`}`
      : "אין מבחנים קרובים ביומן. הוסיפו מבחן כדי שאוכל להעריך מוכנות ולתעדף נושאים.",
    evidence: next ? [`מוכנות = ממוצע ההבנה בנושאי המבחן, משוקלל בסיכון השכחה`, `${next.topics} נושאים במבחן`] : [],
    href: next ? hrefFor("exam_prep", "mixed_practice", null, nextExam?.subjectId, nextExam?.topicIds) : "/schedule?tab=exams",
    hrefLabel: next ? "סימולציית מבחן" : "הוספת מבחן",
  });

  // 4. What should I practice next?
  const top = ranking[0];
  if (top) {
    const c = chooseMethod({ kind: top.topic.subjectKind, understanding: top.topic.understanding, level: top.topic.level, retention: retention(top.topic, now), failStreak: top.topic.failStreak, attempts: top.topic.attempts, examInDays: top.examInDays, effectiveness: input.effectiveness });
    out.push({
      id: "next",
      question: "מה לתרגל עכשיו?",
      answer: `${top.topic.name} בשיטת ${he.methods[c.method as keyof typeof he.methods] ?? c.method}. ${c.reason}`,
      evidence: top.reasons,
      href: plan.items.find((i) => i.topicId === top.topic.id)?.href ?? `/practice/new?topic=${top.topic.id}&adaptive=1`,
      hrefLabel: "להתחיל",
    });
  }

  // 5. Why am I not improving?
  const w = a.weekly.filter((x) => x.answers > 0);
  const last = w.at(-1);
  const prev = w.at(-2);
  let why = "";
  const ev: string[] = [];
  if (!last || !prev) why = "צריך לפחות שבועיים של תרגול כדי למדוד מגמת שיפור. בינתיים — תרגלו באופן קבוע ועקבו כאן.";
  else {
    const dAcc = (last.accuracy ?? 0) - (prev.accuracy ?? 0);
    ev.push(`דיוק: ${prev.accuracy}% → ${last.accuracy}%`, `זמן למידה: ${prev.minutes} → ${last.minutes} דק׳`);
    if (dAcc > 3) why = `דווקא יש שיפור: הדיוק עלה ב-${dAcc} נקודות מהשבוע שעבר.`;
    else {
      const reasons: string[] = [];
      const topMistake = Object.entries(last).filter(([k]) => k in he.mistakes).sort((x, y) => (y[1] as number) - (x[1] as number))[0];
      if (topMistake) reasons.push(`הטעות החוזרת היא "${he.mistakes[topMistake[0] as keyof typeof he.mistakes]}" (${topMistake[1] === 1 ? "פעם אחת" : `${topMistake[1]} פעמים`} השבוע)`);
      if (last.minutes > prev.minutes * 1.2) reasons.push("זמן הלמידה עלה אבל הדיוק לא — אולי יותר מדי קריאה חוזרת ומעט שליפה פעילה ותרגול עצמאי");
      if (input.dueCardsTotal > 40) reasons.push(`${input.dueCardsTotal} כרטיסיות שלא נחזרו בזמן — החומר נשכח בין התרגולים`);
      const stuck = practiced.filter((t) => t.failStreak >= 2);
      if (stuck.length) reasons.push(`${stuck.length} נושאים עם טעויות ברצף (${stuck.slice(0, 2).map((t) => t.name).join(", ")}) — שם כדאי לשנות גישה`);
      why = reasons.length ? `סיבות אפשריות לפי הנתונים: ${reasons.join("; ")}.` : "אין ירידה, אבל גם אין עלייה. נסו לשלב שאלות קשות יותר ושאלות מסוג חדש (transfer).";
    }
  }
  out.push({ id: "why", question: "למה אני לא משתפר/ת?", answer: why, evidence: ev, href: "/analytics", hrefLabel: "לניתוח המלא" });

  // 6. Which topics should I review?
  const fading = input.topics
    .filter((t) => t.lastSuccessAt)
    .map((t) => ({ t, R: retention(t, now) }))
    .filter((x) => x.R < 0.7 || x.t.dueCards > 0)
    .sort((x, y) => x.R - y.R)
    .slice(0, 4);
  out.push({
    id: "review",
    question: "על אילו נושאים לחזור?",
    answer: fading.length
      ? `לפי עקומת השכחה: ${fading.map((x) => `${x.t.name} (זיכרון משוער ${Math.round(x.R * 100)}%${x.t.dueCards ? `, ${x.t.dueCards} כרטיסיות` : ""})`).join(", ")}.`
      : "אין כרגע נושאים בסיכון שכחה. 👍",
    evidence: ["זיכרון משוער מחושב לפי הזמן מאז ההצלחה האחרונה ויציבות הזיכרון בנושא"],
    href: "/flashcards/review",
    hrefLabel: "חזרה על כרטיסיות",
  });

  // 7. How can I improve my next test?
  const lastScores = a.scores.slice(-5);
  const avg = lastScores.length ? Math.round(lastScores.reduce((x, s) => x + s.score, 0) / lastScores.length) : null;
  const tips: string[] = [];
  const mistakesAll: Record<string, number> = {};
  for (const wk of a.weekly.slice(-4)) for (const [k, v] of Object.entries(wk)) if (k in he.mistakes) mistakesAll[k] = (mistakesAll[k] ?? 0) + (v as number);
  const mm = Object.entries(mistakesAll).sort((x, y) => y[1] - x[1])[0];
  if (mm) tips.push(`לצמצם טעויות "${he.mistakes[mm[0] as keyof typeof he.mistakes]}" (${mm[1]} בחודש האחרון)`);
  if (weakest[0]) tips.push(`לחזק את ${weakest[0].name} לפני הכל`);
  tips.push("לעשות סימולציה אחת בתנאי מבחן ולנתח כל טעות");
  out.push({
    id: "improve",
    question: "איך לשפר את הציון במבחן הבא?",
    answer: `${avg !== null ? `הציון הממוצע ב-${lastScores.length} הבחנים האחרונים: ${avg}. ` : ""}שלושה צעדים: ${tips.join("; ")}.`,
    evidence: lastScores.map((s) => `${s.title}: ${s.score}`),
    href: "/practice/new?mode=exam",
    hrefLabel: "סימולציה",
  });

  const struggling = practiced
    .filter((t) => t.failStreak >= 1 || t.understanding < 40)
    .slice(0, 5)
    .map((t) => {
      const step = teachingStep({ failStreak: t.failStreak, attempts: t.attempts, recentAccuracy: t.understanding / 100, level: t.level });
      const c = chooseMethod({ kind: t.subjectKind, understanding: t.understanding, level: t.level, retention: retention(t, now), failStreak: t.failStreak, attempts: t.attempts, examInDays: null, effectiveness: input.effectiveness });
      return { id: t.id, name: t.name, step: TEACHING_STEP_LABEL[step], method: he.methods[c.method as keyof typeof he.methods] ?? c.method, reason: c.reason };
    });

  return { answers: out, ranking: ranking.slice(0, 8), struggling };
}
