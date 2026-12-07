"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { methodSessions, studySessions } from "@/db/schema";
import { authedAction, optionalUuid } from "../action";
import { assertTopic } from "../ownership";
import { aiConfigured, getAI, recordUsage } from "../ai";
import { TEACHING_PRINCIPLES } from "../ai/context";
import { compareRecall } from "@/lib/domain/blurting";
import { XP_RULES } from "@/lib/domain/gamification";
import { recordMasteryEvent } from "../services/mastery";
import { grantXp } from "../services/xp";
import { awardStudyXp } from "../services/study";

const BlurtSchema = z.object({
  coverage: z.number(),
  covered: z.array(z.string()),
  missing: z.array(z.string()),
  errors: z.array(z.string()),
  feedback: z.string(),
});

async function logMethod(userId: string, method: string, topicId: string | null, subjectId: string | null, durationSec: number, sessionId: string) {
  const minutes = Math.round(durationSec / 60);
  let xp = await grantXp(userId, "method_session", `${method}:${sessionId}`, XP_RULES.methodSession);
  if (minutes >= 1) {
    const [s] = await db.insert(studySessions).values({ userId, method, topicId, subjectId, durationMinutes: minutes }).returning();
    xp += await awardStudyXp(userId, s.id, minutes);
  }
  return xp;
}

/**
 * Blurting: compare what the student wrote from memory with the source.
 * Always computes deterministic key-term coverage; adds an AI comparison when available.
 */
export const submitBlurting = authedAction(
  z.object({ topicId: optionalUuid, source: z.string().max(60000).default(""), recall: z.string().trim().min(1, "כתבו את מה שאתם זוכרים").max(30000), durationSec: z.number().int().min(0).max(36000) }),
  async ({ topicId, source, recall, durationSec }, userId) => {
    const topic = await assertTopic(userId, topicId);
    const rule = source.trim() ? compareRecall(source, recall) : null;
    let ai: z.infer<typeof BlurtSchema> | null = null;
    let aiError: string | null = null;
    if ((await aiConfigured()) && (source.trim() || topic)) {
      try {
        const provider = await getAI(userId);
        const { data, usage } = await provider.structured({
          system: `אתה מורה שבודק תרגיל Blurting: התלמיד כתב מהזיכרון כל מה שזכר. ${TEACHING_PRINCIPLES}`,
          messages: [
            {
              role: "user",
              content: `${source.trim() ? `חומר המקור:\n"""${source.slice(0, 40000)}"""` : `הנושא: ${topic?.name}. אין חומר מקור — השווה לידע מקובל ברמת תיכון, וציין רק דברים שאתה בטוח בהם.`}\n\nמה שהתלמיד כתב מהזיכרון:\n"""${recall}"""\n\nהחזר: coverage (0-100, כמה מהרעיונות המרכזיים נזכרו), covered (רעיונות שנזכרו), missing (רעיונות מרכזיים שנשכחו), errors (טעויות עובדתיות או בלבול מושגים), feedback (2-4 משפטים: מה לחזק ומה הצעד הבא).`,
            },
          ],
          schema: BlurtSchema,
          schemaName: "blurting",
        });
        await recordUsage(userId, "blurting", usage);
        ai = { ...data, coverage: Math.max(0, Math.min(100, Math.round(data.coverage))) };
      } catch (e) {
        aiError = e instanceof Error ? e.message : "failed";
      }
    }
    const score = ai?.coverage ?? rule?.coverage ?? null;
    const [s] = await db
      .insert(methodSessions)
      .values({ userId, method: "blurting", topicId: topic?.id ?? null, input: recall, result: { rule, ai, aiError: aiError ? true : undefined }, score })
      .returning();
    if (topic && score !== null) await recordMasteryEvent(userId, topic.id, { score: score / 100, level: "recall", mistakeType: score < 60 ? "knowledge" : null });
    const xp = await logMethod(userId, "blurting", topic?.id ?? null, topic?.subjectId ?? null, durationSec, s.id);
    revalidatePath("/methods");
    return { rule, ai, score, xp, aiFailed: !!aiError };
  },
);

/** Feynman technique without AI: self-review checklist. */
export const submitFeynmanSelf = authedAction(
  z.object({
    topicId: optionalUuid,
    explanation: z.string().trim().min(20, "נסו להסביר בכמה משפטים לפחות").max(30000),
    checklist: z.object({ simple: z.boolean(), example: z.boolean(), why: z.boolean(), noJargon: z.boolean(), gapsFound: z.string().max(4000) }),
    durationSec: z.number().int().min(0).max(36000),
  }),
  async ({ topicId, explanation, checklist, durationSec }, userId) => {
    const topic = await assertTopic(userId, topicId);
    const score = [checklist.simple, checklist.example, checklist.why, checklist.noJargon].filter(Boolean).length * 25;
    const [s] = await db.insert(methodSessions).values({ userId, method: "feynman", topicId: topic?.id ?? null, input: explanation, result: { checklist, self: true }, score }).returning();
    if (topic) await recordMasteryEvent(userId, topic.id, { score: score / 100, level: "understand" });
    const xp = await logMethod(userId, "feynman", topic?.id ?? null, topic?.subjectId ?? null, durationSec, s.id);
    revalidatePath("/methods");
    return { score, xp };
  },
);

/** Logs time spent in an AI Feynman conversation (the score is recorded by the chat route on summary). */
export const logMethodTime = authedAction(z.object({ method: z.enum(["feynman", "active_recall", "cornell"]), topicId: optionalUuid, durationSec: z.number().int().min(60).max(36000) }), async ({ method, topicId, durationSec }, userId) => {
  const topic = await assertTopic(userId, topicId);
  const [s] = await db.insert(studySessions).values({ userId, method, topicId: topic?.id ?? null, subjectId: topic?.subjectId ?? null, durationMinutes: Math.round(durationSec / 60) }).returning();
  return { xp: await awardStudyXp(userId, s.id, Math.round(durationSec / 60)) };
});
