"use server";
import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { conceptMaps, studyAttempts, studyReviews, studySessions } from "@/db/schema";
import { authedAction, UserFacingError } from "../action";
import { aiConfigured, getAI, recordUsage } from "../ai";
import { TEACHING_PRINCIPLES } from "../ai/context";
import { PHYSICS_RULES } from "../ai/prompts";
import { grantXp } from "../services/xp";
import { awardStudyXp } from "../services/study";
import { XP_RULES } from "@/lib/domain/gamification";
import { SUBJECT_KEYS, methodOf, subjectInfo } from "@/lib/smart/methods";
import { nextReview, ratingFor } from "@/lib/smart/analysis";
import { FEYNMAN_TOPICS } from "@/lib/smart/content";
import { usesWord } from "@/lib/smart/words";
import { checkFeynman } from "@/lib/smart/feynman";

const subject = z.enum(SUBJECT_KEYS);
const short = (n: number) => z.string().max(n);

/** Long answers are shortened, not refused: a result must never be lost because of its text. */
const clip = (n: number) => z.string().transform((s) => s.slice(0, n));

const Result = z.object({
  method: short(40),
  topic: short(80),
  itemKey: short(120),
  label: clip(200),
  correct: z.boolean(),
  score: z.number().min(0).max(1),
  hintsUsed: z.number().int().min(0).default(0).transform((n) => Math.min(10, n)),
  rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).optional(),
  mistake: z.object({ q: clip(400), given: clip(300), right: clip(300), why: clip(600).optional() }).nullable().optional(),
});

/** Saves real practice results and reschedules each item (spaced repetition). */
export const recordPractice = authedAction(z.object({ subject, results: z.array(Result).min(1).max(60) }), async ({ subject, results }, userId) => {
  for (const r of results) if (!methodOf(subject, r.method)) throw new Error("unknown method");
  const now = new Date();
  await db.insert(studyAttempts).values(results.map((r) => ({ userId, subject, method: r.method, topic: r.topic, itemKey: r.itemKey, correct: r.correct, score: r.score, hintsUsed: r.hintsUsed, mistake: r.correct ? null : (r.mistake ?? null) })));
  const keys = [...new Set(results.map((r) => r.itemKey))];
  const prev = new Map((await db.select().from(studyReviews).where(and(eq(studyReviews.userId, userId), inArray(studyReviews.itemKey, keys)))).map((p) => [p.itemKey, p]));
  const out: { itemKey: string; dueAt: string; intervalDays: number }[] = [];
  for (const r of results) {
    const p = prev.get(r.itemKey);
    const next = nextReview(p ? { state: p.state as "new", intervalDays: p.intervalDays, ease: p.ease, reps: p.reps, lapses: p.lapses, dueAt: p.dueAt } : undefined, ratingFor(r), now);
    const row = { userId, itemKey: r.itemKey, subject, method: r.method, topic: r.topic, label: r.label, state: next.state, intervalDays: next.intervalDays, ease: next.ease, reps: next.reps, lapses: next.lapses, dueAt: next.dueAt, lastScore: r.score, updatedAt: now };
    await db.insert(studyReviews).values(row).onConflictDoUpdate({ target: [studyReviews.userId, studyReviews.itemKey], set: row });
    prev.set(r.itemKey, { ...row });
    out.push({ itemKey: r.itemKey, dueAt: next.dueAt.toISOString(), intervalDays: next.intervalDays });
  }
  return { saved: results.length, schedule: out };
});

/** End of a practice session: XP once per session and study time (counts toward the streak). */
export const finishPractice = authedAction(z.object({ subject, method: short(40), sessionId: short(40), durationSec: z.number().int().min(0).max(36000), answered: z.number().int().min(0).max(500) }), async ({ subject, method, sessionId, durationSec, answered }, userId) => {
  if (!methodOf(subject, method) || answered < 1) return { xp: 0 };
  let xp = await grantXp(userId, "method_session", `smart:${subject}:${method}:${sessionId}`, XP_RULES.methodSession);
  const minutes = Math.round(durationSec / 60);
  if (minutes >= 1) {
    const [s] = await db.insert(studySessions).values({ userId, method: `smart:${method}`, durationMinutes: minutes }).returning();
    xp += await awardStudyXp(userId, s.id, minutes);
  }
  revalidatePath("/study");
  return { xp };
});

const FeynmanAI = z.object({
  score: z.number(),
  covered: z.array(z.string()),
  missing: z.array(z.string()),
  wrong: z.array(z.object({ said: z.string(), fix: z.string() })),
  improved: z.string(),
  nextTry: z.string(),
});

/** Feynman trainer: what the explanation covers, what is missing or wrong, and a better explanation. */
export const analyzeFeynman = authedAction(z.object({ topicId: short(60), explanation: z.string().trim().min(15, "כתבו לפחות משפט או שניים").max(6000), attempt: z.number().int().min(1).max(20) }), async ({ topicId, explanation, attempt }, userId) => {
  const t = FEYNMAN_TOPICS.find((x) => x.id === topicId);
  if (!t) throw new Error("unknown topic");
  const rule = checkFeynman(t, explanation);
  let ai: z.infer<typeof FeynmanAI> | null = null;
  if (await aiConfigured()) {
    try {
      const p = await getAI(userId);
      const { data, usage } = await p.structured({
        system: `אתה מורה ${t.subject === "hebrew" ? "ללשון" : t.subject === "physics" ? "לפיזיקה" : "למדעים"} לכיתה ח שבודק תרגיל בשיטת פיינמן: התלמיד הסביר נושא במילים שלו. ${TEACHING_PRINCIPLES}${t.subject === "physics" ? `\n${PHYSICS_RULES}` : ""}\nהיה מדויק והוגן: אל תמציא טעויות, ושבח מה שנכון. אל תכתוב LaTeX.`,
        messages: [
          {
            role: "user",
            content: `הנושא: ${t.title}\nהשאלה: ${t.prompt}\nהרעיונות המרכזיים שצריכים להופיע:\n${t.ideas.map((i) => `- ${i.idea}`).join("\n")}\n\nההסבר של התלמיד (ניסיון ${attempt}):\n"""${explanation}"""\n\nהחזר: score (0-100: כמה ההסבר נכון, שלם ופשוט), covered (רעיונות שהוסברו נכון), missing (רעיונות חשובים שחסרים), wrong (משפטים שגויים או מבלבלים מתוך ההסבר: said = מה נכתב, fix = התיקון), improved (הסבר משופר ופשוט של 3-5 משפטים, שמבוסס על מה שהתלמיד כתב ומשלים את החסר), nextTry (משפט אחד: על מה להתמקד בניסיון הבא).`,
          },
        ],
        schema: FeynmanAI,
        schemaName: "feynman_check",
        effort: "low",
        maxTokens: 1400,
      });
      await recordUsage(userId, "smart:feynman", usage);
      ai = { ...data, score: Math.max(0, Math.min(100, Math.round(data.score))) };
    } catch {
      ai = null;
    }
  }
  return { rule, ai, model: t.model };
});

const HINT_STYLE = {
  1: "רמז ראשון: שאלה מכוונת אחת או כיוון כללי. אל תיתן שום חישוב או תשובה.",
  2: "רמז שני: הצבע על הצעד הבא בדיוק (איזו נוסחה / איזו פעולה), אבל אל תבצע אותו ואל תיתן את התוצאה.",
  3: "רמז שלישי: הראה את הצעד הראשון מחושב, ותן לתלמיד להשלים את השאר בעצמו. עדיין אל תכתוב את התשובה הסופית.",
} as const;

/** The coach's gradual hints: never the final answer. Also "explain it another way". */
export const coachHint = authedAction(
  z.object({ subject, question: short(1500), attempt: short(500).default(""), level: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(1), mode: z.enum(["hint", "explain"]).default("hint"), style: z.enum(["simple", "example", "analogy", "steps"]).default("simple") }),
  async ({ subject: subj, question, attempt, level, mode, style }, userId) => {
    if (!(await aiConfigured())) return { text: null as string | null, ai: false };
    const p = await getAI(userId);
    const he = subjectInfo(subj)?.he ?? subj;
    const styles = { simple: "במילים הכי פשוטות שאפשר, כמו לילד", example: "דרך דוגמה מוחשית מהחיים", analogy: "דרך משל/השוואה מהחיים", steps: "שלב אחר שלב, עם הסבר למה בכל שלב" };
    const system = `אתה מאמן לימודים ב${he} לתלמיד כיתה ח. ${TEACHING_PRINCIPLES}${subj === "physics" ? `\n${PHYSICS_RULES}` : ""}\nכתוב קצר (עד 4 משפטים), בעברית, בלי LaTeX.`;
    const task =
      mode === "hint"
        ? `${HINT_STYLE[level]}\n\nהתרגיל:\n${question}${attempt ? `\n\nמה שהתלמיד ניסה: ${attempt}` : ""}`
        : `הסבר את הרעיון שמאחורי התרגיל ${styles[style]}. אל תפתור את התרגיל עצמו.\n\nהתרגיל/הנושא:\n${question}`;
    const r = await p.complete({ system, messages: [{ role: "user", content: task }], maxTokens: 400, effort: "low" });
    await recordUsage(userId, `smart:${mode}`, r.usage);
    if (!r.text.trim()) throw new UserFacingError("המאמן לא החזיר תשובה הפעם. נסו שוב.");
    return { text: r.text.trim(), ai: true };
  },
);

/** Immersion: feedback on a sentence the student wrote with a new word. */
export const checkSentence = authedAction(z.object({ word: short(60), sentence: z.string().trim().min(3).max(400) }), async ({ word, sentence }, userId) => {
  const used = usesWord(sentence, word);
  if (!(await aiConfigured())) return { used, ai: null as null | { ok: boolean; feedback: string; corrected: string } };
  try {
    const p = await getAI(userId);
    const { data, usage } = await p.structured({
      system: "You are a kind English teacher for an Israeli 8th grader. Answer the feedback in Hebrew; keep English examples in English.",
      messages: [{ role: "user", content: `The student wrote a sentence using the word "${word}":\n"${sentence}"\nReturn: ok (true if the sentence is grammatical and uses the word correctly), feedback (1-2 short sentences in Hebrew), corrected (the corrected sentence in English, same as the original if it is already correct).` }],
      schema: z.object({ ok: z.boolean(), feedback: z.string(), corrected: z.string() }),
      schemaName: "sentence_check",
      effort: "low",
      maxTokens: 300,
    });
    await recordUsage(userId, "smart:sentence", usage);
    return { used, ai: data };
  } catch {
    return { used, ai: null };
  }
});

const MapNode = z.object({ id: short(40), label: short(60), x: z.number().min(0).max(1000), y: z.number().min(0).max(1000) });
const MapEdge = z.object({ from: short(40), to: short(40), label: short(80) });
export const saveConceptMap = authedAction(z.object({ id: z.string().uuid().optional(), subject, title: z.string().trim().min(1).max(80), nodes: z.array(MapNode).max(40), edges: z.array(MapEdge).max(80) }), async ({ id, subject, title, nodes, edges }, userId) => {
  if (id) {
    const [m] = await db.update(conceptMaps).set({ title, nodes, edges, updatedAt: new Date() }).where(and(eq(conceptMaps.id, id), eq(conceptMaps.userId, userId))).returning({ id: conceptMaps.id });
    if (m) return { id: m.id };
  }
  const [m] = await db.insert(conceptMaps).values({ userId, subject, title, nodes, edges }).returning({ id: conceptMaps.id });
  return { id: m.id };
});

export const deleteConceptMap = authedAction(z.object({ id: z.string().uuid() }), async ({ id }, userId) => {
  await db.delete(conceptMaps).where(and(eq(conceptMaps.id, id), eq(conceptMaps.userId, userId)));
  return { ok: true };
});
