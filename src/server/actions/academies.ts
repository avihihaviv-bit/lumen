"use server";
import { z } from "zod";
import { and, eq, isNotNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { attemptAnswers, quizAttempts, quizQuestions, quizzes, trickProgress } from "@/db/schema";
import { authedAction, UserFacingError } from "../action";
import { aiConfigured } from "../ai";
import { createQuizWithAttempt, type NewQuestion } from "../services/quiz";
import { generateQuestions } from "../services/generate";
import { grantXp, evaluateAchievements } from "../services/xp";
import { getCurrentUser } from "../auth";
import { XP_RULES } from "@/lib/domain/gamification";
import { SAT_DOMAINS, satBank, type SatDomain } from "@/content/sat";
import { TRICKS } from "@/content/tricks";

const domainEnum = z.enum(Object.keys(SAT_DOMAINS) as [SatDomain, ...SatDomain[]]);

/** Best result per question prompt in previous SAT attempts (true = answered correctly at least once). */
async function satHistory(userId: string) {
  const rows = await db
    .select({ prompt: quizQuestions.prompt, score: attemptAnswers.score })
    .from(attemptAnswers)
    .innerJoin(quizQuestions, eq(quizQuestions.id, attemptAnswers.questionId))
    .innerJoin(quizzes, eq(quizzes.id, quizQuestions.quizId))
    .innerJoin(quizAttempts, eq(quizAttempts.id, attemptAnswers.attemptId))
    .where(and(eq(attemptAnswers.userId, userId), eq(quizzes.track, "sat"), isNotNull(quizAttempts.submittedAt)));
  const m = new Map<string, boolean>();
  for (const r of rows) m.set(r.prompt, (m.get(r.prompt) ?? false) || (r.score ?? 0) >= 0.6);
  return m;
}

export const startSat = authedAction(
  z.object({ section: z.enum(["math", "rw", "all"]).default("all"), domain: domainEnum.nullish(), mode: z.enum(["practice", "module"]).default("practice"), count: z.number().int().min(3).max(30).default(8), useAI: z.boolean().default(false) }),
  async ({ section, domain, mode, count, useAI }, userId) => {
    const hist = await satHistory(userId);
    let pool = satBank.filter((q) => (domain ? q.domain === domain : section === "all" || SAT_DOMAINS[q.domain].section === section));
    // Wrong before → unseen → already correct
    const rank = (p: string) => (hist.get(p) === false ? 0 : hist.has(p) ? 2 : 1);
    pool = [...pool].sort((a, b) => rank(a.prompt) - rank(b.prompt) || Math.random() - 0.5);
    const target = mode === "module" ? (section === "math" ? 22 : section === "rw" ? 27 : count) : count;
    const picked = pool.slice(0, target);
    const questions: NewQuestion[] = picked.map((q) => ({
      type: q.type,
      prompt: q.prompt,
      options: q.options ?? [],
      answer: q.answer,
      explanation: q.explanation,
      topicId: null,
      topicLabel: SAT_DOMAINS[q.domain].he,
      difficulty: q.difficulty,
      cognitiveLevel: "apply",
    }));
    // Top up with AI-generated SAT-style questions when requested (and available).
    const missing = target - questions.length;
    if (missing > 0 && useAI) {
      if (!(await aiConfigured())) throw new UserFacingError("השלמת שאלות עם AI אינה זמינה. אפשר לתרגל עם מאגר השאלות המובנה.");
      const domains = domain ? [domain] : (Object.keys(SAT_DOMAINS) as SatDomain[]).filter((d) => section === "all" || SAT_DOMAINS[d].section === section);
      const gen = await generateQuestions(userId, {
        topics: domains.map((d) => ({ name: `SAT ${SAT_DOMAINS[d].name}` })),
        count: Math.min(25, missing),
        difficulty: "mixed",
        types: ["mcq", "numeric"],
        style:
          "Original SAT-style questions (digital SAT format). Write the question in English like the real test (Reading & Writing: short passage + one question with 4 choices; Math: word problems and algebra, numeric answers allowed). Write the explanation in Hebrew. Do not copy or claim to be official College Board questions.",
      });
      questions.push(...gen.map((q) => ({ ...q, topicId: null, topicLabel: SAT_DOMAINS[domains[q.topicIndex] ?? domains[0]].he })));
    }
    if (!questions.length) throw new UserFacingError("אין שאלות זמינות בתחום הזה.");
    const minutesPerQ = section === "math" || (domain && SAT_DOMAINS[domain].section === "math") ? 1.6 : 1.2;
    const title = mode === "module" ? `SAT · סימולציית מודול (${section === "math" ? "Math" : section === "rw" ? "Reading & Writing" : "משולב"})` : `SAT · ${domain ? SAT_DOMAINS[domain].name : section === "math" ? "Math" : section === "rw" ? "Reading & Writing" : "תרגול משולב"}`;
    const attemptId = await createQuizWithAttempt(
      userId,
      { title, mode: mode === "module" ? "exam" : "practice", track: "sat", subjectId: null, topicIds: [], difficulty: "mixed", timeLimitSec: mode === "module" ? Math.round(questions.length * minutesPerQ * 60) : null, source: missing > 0 && useAI ? "ai" : "bank" },
      questions,
    );
    return { attemptId, count: questions.length, bankOnly: !(missing > 0 && useAI), short: questions.length < target };
  },
);

export const setTrickLearned = authedAction(z.object({ trickId: z.string().max(60), learned: z.boolean() }), async ({ trickId, learned }, userId) => {
  if (!TRICKS.some((t) => t.id === trickId)) throw new UserFacingError("הטריק לא נמצא");
  await db
    .insert(trickProgress)
    .values({ userId, trickId, learnedAt: learned ? new Date() : null })
    .onConflictDoUpdate({ target: [trickProgress.userId, trickProgress.trickId], set: { learnedAt: learned ? new Date() : null } });
  let xp = 0;
  if (learned) {
    xp = await grantXp(userId, "trick_learned", trickId, XP_RULES.trickLearned);
    const u = await getCurrentUser();
    if (u) await evaluateAchievements(userId, u.prefs.timezone);
  }
  revalidatePath("/tricks");
  return { xp };
});

export const startTrickQuiz = authedAction(z.object({ trickId: z.string().max(60), level: z.enum(["easy", "medium", "hard", "all"]).default("all") }), async ({ trickId, level }, userId) => {
  const t = TRICKS.find((x) => x.id === trickId);
  if (!t) throw new UserFacingError("הטריק לא נמצא");
  const levels = level === "all" ? (["easy", "medium", "hard"] as const) : [level];
  const questions: NewQuestion[] = levels.flatMap((l) =>
    t.practice[l].map((q) => ({ type: "numeric" as const, prompt: q.prompt, options: [], answer: q.answer, explanation: q.explanation, topicId: null, topicLabel: t.name, difficulty: l, cognitiveLevel: "apply" as const })),
  );
  await db
    .insert(trickProgress)
    .values({ userId, trickId, lastPracticedAt: new Date() })
    .onConflictDoUpdate({ target: [trickProgress.userId, trickProgress.trickId], set: { lastPracticedAt: new Date() } });
  const attemptId = await createQuizWithAttempt(userId, { title: `טריק: ${t.name}`, mode: "practice", track: "trick", subjectId: null, topicIds: [], difficulty: level, timeLimitSec: null, source: "bank" }, questions);
  return { attemptId };
});
