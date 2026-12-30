"use server";
import { SHORT_VIDEOS, type ShortVideo } from "@/lib/videos";
import { z } from "zod";
import { and, asc, count, eq, gte, lte, notInArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { flashcards, scrollBreaks, scrollLogs } from "@/db/schema";
import { authedAction, isoDate, uuid } from "../action";
import { getCurrentUser } from "../auth";
import { localDateISO, localMinutesNow } from "@/lib/dates";
import { XP_RULES } from "@/lib/domain/gamification";
import { grantXp, evaluateAchievements } from "../services/xp";
import { TRICKS } from "@/content/tricks";
import { satBank } from "@/content/sat";
import { autoGrade } from "@/lib/domain/grading";

export const logScrollMinutes = authedAction(z.object({ date: isoDate, minutes: z.number().int().min(0).max(1440) }), async ({ date, minutes }, userId) => {
  await db.insert(scrollLogs).values({ userId, date, minutes }).onConflictDoUpdate({ target: [scrollLogs.userId, scrollLogs.date], set: { minutes } });
  revalidatePath("/scroly");
});

export type BreakActivity =
  | { kind: "card"; id: string; front: string; back: string }
  | { kind: "question"; id: string; source: "trick" | "sat"; prompt: string; options: string[]; type: "numeric" | "mcq" };

/** A short learning activity: a due flashcard first, otherwise a built-in practice question. */
export const getBreakActivity = authedAction(z.object({}), async (_, userId): Promise<BreakActivity> => {
  const [card] = await db
    .select({ id: flashcards.id, front: flashcards.front, back: flashcards.back })
    .from(flashcards)
    .where(and(eq(flashcards.userId, userId), lte(flashcards.dueAt, new Date())))
    .orderBy(asc(flashcards.dueAt))
    .limit(1);
  if (card) return { kind: "card", ...card };
  if (Math.random() < 0.5) {
    const t = TRICKS[Math.floor(Math.random() * TRICKS.length)];
    const lvl = (["easy", "medium"] as const)[Math.floor(Math.random() * 2)];
    const i = Math.floor(Math.random() * t.practice[lvl].length);
    return { kind: "question", source: "trick", id: `${t.id}:${lvl}:${i}`, prompt: `${t.name} — ${t.practice[lvl][i].prompt}`, options: [], type: "numeric" };
  }
  const q = satBank[Math.floor(Math.random() * satBank.length)];
  return { kind: "question", source: "sat", id: q.id, prompt: q.prompt, options: q.options ?? [], type: q.type };
});

function lookup(source: "trick" | "sat", id: string) {
  if (source === "sat") {
    const q = satBank.find((x) => x.id === id);
    return q ? { type: q.type, answer: q.answer, explanation: q.explanation, options: q.options ?? [] } : null;
  }
  const [tid, lvl, i] = id.split(":");
  const t = TRICKS.find((x) => x.id === tid);
  const q = t?.practice[lvl as "easy"]?.[Number(i)];
  return q ? { type: "numeric", answer: q.answer, explanation: q.explanation, options: [] } : null;
}

export const checkBreakQuestion = authedAction(z.object({ source: z.enum(["trick", "sat"]), id: z.string().max(60), response: z.string().max(200) }), async ({ source, id, response }) => {
  const q = lookup(source, id);
  if (!q) return { correct: false, answer: "", explanation: "" };
  const correct = !!autoGrade(q, response);
  return { correct, answer: q.type === "mcq" ? q.options[Number(q.answer)] : q.answer, explanation: q.explanation };
});

export const completeBreak = authedAction(z.object({ activity: z.string().max(40), correct: z.boolean().nullable() }), async ({ activity, correct }, userId) => {
  const user = await getCurrentUser();
  const tz = user?.prefs.timezone ?? "Asia/Jerusalem";
  const [b] = await db.insert(scrollBreaks).values({ userId, activity, completed: true, correct }).returning();
  // "Today" is the student's day, not the last 24 hours.
  const startOfDay = new Date(Date.now() - localMinutesNow(new Date(), tz) * 60_000 - 60_000);
  const [{ n }] = await db.select({ n: count() }).from(scrollBreaks).where(and(eq(scrollBreaks.userId, userId), eq(scrollBreaks.completed, true), gte(scrollBreaks.createdAt, startOfDay)));
  // Capped per day so breaks motivate without becoming an XP farm.
  const xp = n <= XP_RULES.learningBreaksPerDay ? await grantXp(userId, "learning_break", b.id, XP_RULES.learningBreak) : 0;
  await evaluateAchievements(userId, tz);
  revalidatePath("/scroly");
  return { xp, today: n, date: localDateISO(new Date(), tz) };
});

export const skipBreak = authedAction(z.object({ id: uuid.optional() }), async (_, userId) => {
  await db.insert(scrollBreaks).values({ userId, activity: "skipped", completed: false });
});

const shuffle = <T,>(a: T[]) => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};

/**
 * A batch for the vertical learning feed: the student's due flashcards first
 * (so scrolling doubles as spaced repetition), mixed with short built-in questions.
 * `exclude` holds ids already shown in this session; when the pool is exhausted
 * the client simply gets fewer items and can restart.
 */
/** A feed item: a break activity, or a short verified teaching video. */
export type FeedItem = BreakActivity | ({ kind: "video" } & Omit<ShortVideo, "id"> & { id: string; youtubeId: string });

export const getFeedBatch = authedAction(z.object({ exclude: z.array(z.string().max(80)).max(5000).default([]) }), async ({ exclude }, userId): Promise<FeedItem[]> => {
  const seen = new Set(exclude);
  // Cards already shown are left out in the query: otherwise a long feed runs out of due cards.
  const shownCards = exclude.filter((id) => uuid.safeParse(id).success);
  const cards = (
    await db
      .select({ id: flashcards.id, front: flashcards.front, back: flashcards.back })
      .from(flashcards)
      .where(and(eq(flashcards.userId, userId), lte(flashcards.dueAt, new Date()), shownCards.length ? notInArray(flashcards.id, shownCards) : undefined))
      .orderBy(asc(flashcards.dueAt))
      .limit(6)
  )
    .map((c) => ({ kind: "card" as const, ...c }));

  const tricks: BreakActivity[] = TRICKS.flatMap((t) =>
    (["easy", "medium"] as const).flatMap((lvl) =>
      t.practice[lvl].map((q, i) => ({ kind: "question" as const, source: "trick" as const, id: `${t.id}:${lvl}:${i}`, prompt: `${t.name}\n\n${q.prompt}`, options: [] as string[], type: "numeric" as const })),
    ),
  );
  const sat: BreakActivity[] = satBank.map((q) => ({ kind: "question" as const, source: "sat" as const, id: q.id, prompt: q.prompt, options: q.options ?? [], type: q.type }));
  const questions = shuffle([...tricks, ...sat]).filter((q) => !seen.has(q.id)).slice(0, 8);

  // Interleave: a card after every ~2 questions.
  const out: BreakActivity[] = [];
  const qs = [...questions];
  const cs = [...cards];
  while (qs.length || cs.length) {
    for (let k = 0; k < 2 && qs.length; k++) out.push(qs.shift()!);
    if (cs.length) out.push(cs.shift()!);
  }
  // Two short videos per batch, spread through it.
  const videos = shuffle(SHORT_VIDEOS.filter((v) => !seen.has(`video:${v.id}`)))
    .slice(0, 2)
    .map((v) => ({ ...v, kind: "video" as const, id: `video:${v.id}`, youtubeId: v.id }));
  const feed: FeedItem[] = [...out];
  videos.forEach((v, i) => feed.splice(Math.min(feed.length, 2 + i * 5), 0, v));
  return feed;
});
