"use server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { flashcardReviews, flashcards, materials, studySessions } from "@/db/schema";
import { authedAction, optionalUuid, uuid, UserFacingError } from "../action";
import { assertSubject, assertTopic } from "../ownership";
import { schedule, type Rating } from "@/lib/domain/srs";
import { cardRatingEvent } from "@/lib/domain/mastery";
import { XP_RULES } from "@/lib/domain/gamification";
import { recordMasteryEvent } from "../services/mastery";
import { grantXp, evaluateAchievements } from "../services/xp";
import { awardStudyXp } from "../services/study";
import { generateFlashcards } from "../services/generate";
import { getCurrentUser } from "../auth";
import { localDateISO } from "@/lib/dates";
import { uploadSchema, uploadsToParts } from "../uploads";

const cardInput = z.object({
  front: z.string().trim().min(1, "נא למלא את הצד הקדמי").max(2000),
  back: z.string().trim().min(1, "נא למלא את הצד האחורי").max(4000),
  subjectId: optionalUuid,
  topicId: optionalUuid,
  difficulty: z.number().int().min(1).max(3).default(2),
  imageUrl: z.string().url("קישור לא תקין").max(1000).regex(/^https?:\/\//i, "הקישור צריך להתחיל ב-https://").nullish().or(z.literal("").transform(() => null)),
});

async function resolveRefs(userId: string, subjectId: string | null | undefined, topicId: string | null | undefined) {
  const topic = await assertTopic(userId, topicId);
  const sid = topic?.subjectId ?? subjectId ?? null;
  await assertSubject(userId, sid);
  return { subjectId: sid, topicId: topic?.id ?? null };
}

export const createCard = authedAction(cardInput, async (input, userId) => {
  const refs = await resolveRefs(userId, input.subjectId, input.topicId);
  const [c] = await db.insert(flashcards).values({ ...input, ...refs, userId, source: "manual" }).returning();
  revalidatePath("/flashcards");
  return c;
});

export const updateCard = authedAction(cardInput.extend({ id: uuid }), async ({ id, ...input }, userId) => {
  const refs = await resolveRefs(userId, input.subjectId, input.topicId);
  const hit = await db.update(flashcards).set({ ...input, ...refs }).where(and(eq(flashcards.id, id), eq(flashcards.userId, userId))).returning({ id: flashcards.id });
  if (!hit.length) throw new UserFacingError("הכרטיסייה הזו כבר נמחקה. רעננו את העמוד.");
  revalidatePath("/flashcards");
});

export const deleteCard = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  await db.delete(flashcards).where(and(eq(flashcards.id, id), eq(flashcards.userId, userId)));
  revalidatePath("/flashcards");
});

export const saveCards = authedAction(
  z.object({
    subjectId: optionalUuid,
    topicId: optionalUuid,
    materialId: optionalUuid,
    source: z.enum(["ai", "lesson", "research", "manual"]).default("ai"),
    cards: z.array(z.object({ front: z.string().trim().min(1).max(2000), back: z.string().trim().min(1).max(4000), difficulty: z.number().int().min(1).max(3).default(2) })).min(1).max(60),
  }),
  async ({ cards, source, materialId, ...rest }, userId) => {
    const refs = await resolveRefs(userId, rest.subjectId, rest.topicId);
    if (materialId) {
      const [m] = await db.select({ id: materials.id }).from(materials).where(and(eq(materials.id, materialId), eq(materials.userId, userId)));
      if (!m) throw new UserFacingError("החומר לא נמצא");
    }
    await db.insert(flashcards).values(cards.map((c) => ({ ...c, ...refs, materialId: materialId ?? null, userId, source })));
    revalidatePath("/flashcards");
    return { count: cards.length };
  },
);

export const reviewCard = authedAction(z.object({ id: uuid, rating: z.number().int().min(1).max(4) }), async ({ id, rating }, userId) => {
  const [card] = await db.select().from(flashcards).where(and(eq(flashcards.id, id), eq(flashcards.userId, userId)));
  if (!card) throw new UserFacingError("הכרטיסייה לא נמצאה");
  const now = new Date();
  // The same card remembered twice in a few minutes (another tab, the feed) is one review, not two bigger gaps.
  if (rating > 1 && card.state === "review" && card.dueAt > now && card.lastReviewedAt && +now - +card.lastReviewedAt < 10 * 60_000) return { xp: 0, dueAt: card.dueAt.toISOString(), state: card.state };
  const next = schedule(
    { state: card.state as "new", intervalDays: card.intervalDays, ease: card.ease, reps: card.reps, lapses: card.lapses },
    rating as Rating,
    now,
  );
  await db
    .update(flashcards)
    .set({ state: next.state, intervalDays: next.intervalDays, ease: next.ease, reps: next.reps, lapses: next.lapses, dueAt: next.dueAt, lastReviewedAt: now })
    .where(eq(flashcards.id, id));
  await db.insert(flashcardReviews).values({ userId, cardId: id, rating, intervalBefore: card.intervalDays, intervalAfter: next.intervalDays, reviewedAt: now });
  if (card.topicId) await recordMasteryEvent(userId, card.topicId, cardRatingEvent(rating as Rating, now));
  const user = await getCurrentUser();
  const day = localDateISO(now, user?.prefs.timezone);
  // XP once per card per day — re-rating the same card doesn't farm XP.
  const xp = await grantXp(userId, "card_review", `${id}:${day}`, XP_RULES.cardReview);
  return { xp, dueAt: next.dueAt.toISOString(), state: next.state };
});

/** Logs the time spent in a review session as a study session (spaced repetition). */
export const finishReviewSession = authedAction(
  z.object({ minutes: z.number().int().min(0).max(300), reviewed: z.number().int().min(0), topicId: optionalUuid, subjectId: optionalUuid }),
  async ({ minutes, reviewed, topicId, subjectId }, userId) => {
    let xp = 0;
    if (minutes >= 1 && reviewed > 0) {
      const refs = await resolveRefs(userId, subjectId, topicId);
      const [s] = await db.insert(studySessions).values({ userId, ...refs, method: "spaced_repetition", durationMinutes: minutes }).returning();
      xp = await awardStudyXp(userId, s.id, minutes);
    } else {
      const user = await getCurrentUser();
      if (user) await evaluateAchievements(userId, user.prefs.timezone);
    }
    revalidatePath("/flashcards");
    return { xp };
  },
);

export const aiGenerateCards = authedAction(
  z.object({
    subjectId: optionalUuid,
    topicId: optionalUuid,
    count: z.number().int().min(1).max(30).default(10),
    language: z.enum(["he", "en", "auto"]).default("auto"),
    text: z.string().max(60000).optional(),
    focus: z.string().max(500).optional(),
    files: z.array(uploadSchema).max(3).default([]),
  }),
  async (input, userId) => {
    const subject = await assertSubject(userId, input.subjectId);
    const topic = await assertTopic(userId, input.topicId);
    const parts = uploadsToParts(input.files);
    if (!topic && !subject && !input.text?.trim() && !parts.length && !input.focus?.trim())
      throw new UserFacingError("בחרו נושא, הדביקו טקסט או צרפו קובץ כדי ליצור כרטיסיות.");
    return generateFlashcards(userId, {
      subject: subject?.name,
      topic: topic?.name,
      count: input.count,
      language: input.language,
      focus: input.focus,
      source: input.text?.trim() || parts.length ? { text: input.text, parts } : undefined,
    });
  },
);
