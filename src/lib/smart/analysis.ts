/**
 * Smart Study analysis: turns real practice results into review scheduling,
 * progress numbers and coaching advice. Pure functions — easy to test.
 */
import { schedule, type Rating, type SrsCard } from "@/lib/domain/srs";
import { SMART_METHODS, SMART_SUBJECTS, methodOf, type SmartSubject } from "./methods";

/** Easy → longer gap; correct but hard (hints / slow) → soon; wrong → back to practice now. */
export function ratingFor(r: { correct: boolean; score: number; hintsUsed: number; rating?: Rating }): Rating {
  if (r.rating) return r.rating;
  if (!r.correct) return 1;
  if (r.hintsUsed > 0 || r.score < 0.8) return 2;
  return 3;
}

export type ReviewRow = SrsCard & { dueAt: Date };
export function nextReview(prev: ReviewRow | undefined, rating: Rating, now = new Date()) {
  const card: SrsCard = prev ?? { state: "new", intervalDays: 0, ease: 2.5, reps: 0, lapses: 0 };
  return schedule(card, rating, now);
}

export type Attempt = { subject: string; method: string; topic: string; correct: boolean; score: number; hintsUsed: number; createdAt: Date; mistake: { q: string; given: string; right: string; why?: string } | null };

export type TopicStat = { subject: string; topic: string; n: number; acc: number; last: Date };
export type SubjectStat = { subject: SmartSubject; he: string; n: number; acc: number | null; methods: { key: string; he: string; n: number; acc: number | null }[]; memoryAcc: number | null; understandingAcc: number | null; verdict: "understands" | "memorizing" | "building" | null };

const pct = (xs: Attempt[]) => (xs.length ? Math.round((xs.reduce((a, x) => a + x.score, 0) / xs.length) * 100) : null);

export function analyze(attempts: Attempt[], now = new Date(), tz = "Asia/Jerusalem") {
  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: tz });
  const subjects: SubjectStat[] = SMART_SUBJECTS.map((s) => {
    const mine = attempts.filter((a) => a.subject === s.key);
    const methods = SMART_METHODS[s.key].map((m) => {
      const xs = mine.filter((a) => a.method === m.key);
      return { key: m.key, he: m.he, n: xs.length, acc: pct(xs) };
    });
    const mem = mine.filter((a) => methodOf(s.key, a.method)?.kind === "memory");
    const und = mine.filter((a) => methodOf(s.key, a.method)?.kind === "understanding");
    const memoryAcc = mem.length >= 3 ? pct(mem) : null;
    const understandingAcc = und.length >= 3 ? pct(und) : null;
    // Understanding vs memorising: good recall but weak on explain/apply tasks = memorising.
    let verdict: SubjectStat["verdict"] = null;
    if (understandingAcc !== null && understandingAcc >= 75) verdict = "understands";
    else if (memoryAcc !== null && memoryAcc >= 75 && understandingAcc !== null && understandingAcc < 60) verdict = "memorizing";
    else if (mine.length >= 3) verdict = "building";
    return { subject: s.key, he: s.he, n: mine.length, acc: pct(mine), methods, memoryAcc, understandingAcc, verdict };
  });

  const byTopic = new Map<string, Attempt[]>();
  for (const a of attempts) byTopic.set(`${a.subject}|${a.topic}`, [...(byTopic.get(`${a.subject}|${a.topic}`) ?? []), a]);
  const topics: TopicStat[] = [...byTopic.entries()].map(([k, xs]) => {
    const subject = k.slice(0, k.indexOf("|"));
    const topic = k.slice(subject.length + 1);
    // Recent answers count more: the last 10 decide.
    const recent = [...xs].sort((a, b) => +b.createdAt - +a.createdAt).slice(0, 10);
    return { subject, topic, n: xs.length, acc: pct(recent) ?? 0, last: recent[0].createdAt };
  });
  const strong = topics.filter((t) => t.n >= 5 && t.acc >= 80).sort((a, b) => b.acc - a.acc);
  const weak = topics.filter((t) => t.n >= 3 && t.acc < 60).sort((a, b) => a.acc - b.acc);

  // Last 14 days: answers and accuracy per local day.
  const days: { date: string; n: number; acc: number | null }[] = [];
  for (let i = 13; i >= 0; i--) {
    // By calendar date, so the hour that clocks move never skips or repeats a day.
    const d = new Date(Date.parse(`${day(now)}T12:00:00Z`) - i * 864e5).toISOString().slice(0, 10);
    const xs = attempts.filter((a) => day(a.createdAt) === d);
    days.push({ date: d, n: xs.length, acc: pct(xs) });
  }

  const mistakes = attempts.filter((a) => a.mistake).sort((a, b) => +b.createdAt - +a.createdAt);
  return { subjects, topics, strong, weak, days, mistakes, total: attempts.length, correct: attempts.filter((a) => a.correct).length };
}

export type Analysis = ReturnType<typeof analyze>;

export type Task = { kind: "review" | "weak" | "understand" | "try" | "start"; title: string; why: string; href: string; minutes: number; subject: SmartSubject };

/** "What should I study today?" — built only from the student's real data (or a clear starter list when there is none). */
export function todayTasks(a: Analysis, due: { subject: string; method: string; n: number }[]): Task[] {
  const tasks: Task[] = [];
  const he = (s: string) => SMART_SUBJECTS.find((x) => x.key === s)?.he ?? s;
  for (const d of [...due].sort((x, y) => y.n - x.n).slice(0, 3)) {
    const m = methodOf(d.subject, d.method);
    if (!m) continue;
    tasks.push({ kind: "review", subject: d.subject as SmartSubject, title: `חזרה: ${d.n === 1 ? "פריט אחד" : `${d.n} פריטים`} ב${he(d.subject)}`, why: "הגיע הזמן לחזור עליהם — ממש לפני שהם נשכחים.", href: `/study/${d.subject}/${d.method}?review=1`, minutes: Math.min(15, 2 + d.n) });
  }
  for (const w of a.weak.slice(0, 2)) {
    const rec = recommendMethod(w.subject as SmartSubject, a);
    tasks.push({ kind: "weak", subject: w.subject as SmartSubject, title: `לחזק: ${w.topic} (${he(w.subject)})`, why: `הדיוק האחרון בנושא ${w.acc}%. ${rec.reason}`, href: `/study/${w.subject}/${rec.method}${w.subject === "math" ? `?topic=${encodeURIComponent(w.topic)}` : ""}`, minutes: 10 });
  }
  for (const s of a.subjects.filter((x) => x.verdict === "memorizing").slice(0, 1)) {
    const m = SMART_METHODS[s.subject].find((x) => x.kind === "understanding")!;
    tasks.push({ kind: "understand", subject: s.subject, title: `מעבר מזיכרון להבנה: ${s.he}`, why: `בשליפה מהזיכרון ${s.memoryAcc}%, אבל במשימות הבנה ${s.understandingAcc}% — נראה שיש שינון בלי הבנה מלאה.`, href: `/study/${s.subject}/${m.key}`, minutes: 10 });
  }
  const tried = a.subjects.filter((s) => s.n > 0);
  for (const s of tried) {
    const untried = s.methods.find((m) => m.n === 0);
    if (untried && tasks.length < 6) tasks.push({ kind: "try", subject: s.subject, title: `לנסות שיטה חדשה: ${untried.he} (${s.he})`, why: "כל שיטה מחזקת צד אחר. שלוש השיטות ביחד נותנות הבנה וזיכרון.", href: `/study/${s.subject}/${untried.key}`, minutes: 8 });
  }
  if (!tasks.length) {
    tasks.push(
      { kind: "start", subject: "math", title: "תרגול מכוון במתמטיקה", why: "עוד אין נתונים — נתחיל לגלות מה חזק ומה חלש.", href: "/study/math/deliberate_practice", minutes: 10 },
      { kind: "start", subject: "english", title: "שליפה מהזיכרון: אוצר מילים באנגלית", why: "5 דקות שמראות כמה מהמילים באמת זכורות.", href: "/study/english/active_recall", minutes: 5 },
      { kind: "start", subject: "physics", title: "שיטת פיינמן: הסבירו כוח שקול", why: "בודק הבנה, לא שינון.", href: "/study/physics/feynman", minutes: 8 },
    );
  }
  return tasks.slice(0, 6);
}

/** The best method for a subject right now, with the reason. */
export function recommendMethod(subject: SmartSubject, a: Analysis): { method: string; reason: string } {
  const s = a.subjects.find((x) => x.subject === subject)!;
  const methods = SMART_METHODS[subject];
  if (s.verdict === "memorizing") {
    const m = methods.find((x) => x.kind === "understanding")!;
    return { method: m.key, reason: `${m.he} תבנה הבנה, לא רק זיכרון.` };
  }
  const weakMethod = s.methods.filter((m) => m.n >= 3 && (m.acc ?? 100) < 60).sort((x, y) => (x.acc ?? 0) - (y.acc ?? 0))[0];
  if (subject === "math" && (weakMethod || (s.acc ?? 100) < 60)) return { method: "worked_examples", reason: "כשנושא חלש, כדאי להתחיל מדוגמאות פתורות ואז לתרגל לבד." };
  const untried = s.methods.find((m) => m.n === 0);
  if (untried) return { method: untried.key, reason: `עוד לא ניסית ${untried.he}.` };
  const best = [...s.methods].sort((x, y) => (x.acc ?? 0) - (y.acc ?? 0))[0];
  return { method: best.key, reason: `${best.he} היא השיטה שבה יש הכי הרבה מקום לשיפור.` };
}
