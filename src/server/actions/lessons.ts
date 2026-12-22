"use server";
import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { materials, methodSessions, subjects, topics } from "@/db/schema";
import { authedAction, uuid, UserFacingError } from "../action";
import { aiConfigured, getAI, recordUsage } from "../ai";
import { grantXp } from "../services/xp";
import { recordMasteryEvent } from "../services/mastery";
import { XP_RULES } from "@/lib/domain/gamification";
import { builtinLesson } from "@/lib/lessons/builtin";
import { sanitizeLesson, type Slide } from "@/lib/lessons/types";
import { localDateISO } from "@/lib/dates";
import { LEVEL_TOPICS, PLACEMENT, scorePlacement } from "@/lib/domain/english-level";
import { levelForPrompt, loadEnglishLevel } from "../services/english-level";
import { uploadSchema, uploadsToParts } from "../uploads";
import type { AIContentPart } from "../ai/types";

const lessonId = z.string().trim().min(1).max(80).regex(/^[a-z0-9-]+$/i);

async function lessonTitle(userId: string, id: string) {
  const b = builtinLesson(id);
  if (b) return b.title;
  const [m] = await db.select({ title: materials.title }).from(materials).where(and(eq(materials.id, id), eq(materials.userId, userId))).limit(1);
  return m?.title ?? null;
}

/** Saves a real result from a finished (or partly answered) lesson deck. The score is what the student actually answered. */
export const saveLessonResult = authedAction(
  z.object({ lessonId, ok: z.number().int().min(0).max(500), total: z.number().int().min(1).max(500) }),
  async ({ lessonId: id, ok, total }, userId) => {
    if (ok > total) throw new UserFacingError("תוצאה לא תקינה");
    const title = await lessonTitle(userId, id);
    if (!title) throw new UserFacingError("השיעור לא נמצא");
    const pct = Math.round((ok / total) * 100);
    const [topic] = await db.select({ id: topics.id }).from(topics).where(and(eq(topics.userId, userId), eq(topics.name, title))).limit(1);
    await db.insert(methodSessions).values({ userId, method: "lesson", topicId: topic?.id ?? null, input: id, score: pct, result: { ok, total } });
    if (topic) await recordMasteryEvent(userId, topic.id, { score: ok / total, level: "apply" });
    await grantXp(userId, "lesson", `${id}:${localDateISO(new Date(), "Asia/Jerusalem")}`, XP_RULES.methodSession);
    revalidatePath("/english");
    return { pct };
  },
);

/** The quick level check: scored on the server from the student's real answers. */
export const savePlacement = authedAction(z.object({ answers: z.array(z.number().int().min(-1).max(9)).length(PLACEMENT.length) }), async ({ answers }, userId) => {
  const r = scorePlacement(answers);
  await db.insert(methodSessions).values({ userId, method: "placement", input: "english", score: r.pct, result: { byTopic: r.byTopic, answers } });
  const mine = await db.select({ id: topics.id, name: topics.name }).from(topics).where(eq(topics.userId, userId));
  for (const t of LEVEL_TOPICS) {
    const topic = mine.find((x) => x.name === t.name);
    const pct = r.byTopic[t.id];
    if (topic && typeof pct === "number") await recordMasteryEvent(userId, topic.id, { score: pct / 100, level: "understand" });
  }
  await grantXp(userId, "placement", localDateISO(new Date(), "Asia/Jerusalem"), XP_RULES.methodSession);
  revalidatePath("/english");
  return r;
});

const LEVELS = { beginner: "מתחיל", intermediate: "בינוני", advanced: "מתקדם" } as const;

const SlideSchema = z.looseObject({ type: z.string() });
const DeckSchema = z.object({ title: z.string(), slides: z.array(SlideSchema) });

const FORMAT = `Return JSON: {"title": string (Hebrew), "slides": Slide[]}. Slide types (fields):
- title {type, title, subtitle?}
- concept {type, kicker?, title, body?, points?: string[], tip?, example?: {en, he}}
- table {type, title, headers: string[], rows: string[][] (same length as headers), note?}
- steps {type, title, steps: [{text, example?}]}
- mcq {type, title?, question, options: string[], answer: number (0-based index), explain}
- fill {type, title, items: [{before, answer: string | string[], after?, hint?}]}
- match {type, title, pairs: [[left, right], ...] (3-6 pairs, every right side different)}
- flashcards {type, title, cards: [{front, back}]}
- mistakes {type, title, items: [{wrong, right, why}]}
- summary {type, title, points: string[]}
Inline marks in any text: **bold**, ==highlight==, [[English text]] (wrap EVERY English word or sentence inside Hebrew text in [[...]]).`;

/** The student asks for a study file on a topic; the AI writes a full lesson deck at the level they chose. */
export const requestLesson = authedAction(
  z.object({
    topic: z.string().trim().max(300).default(""),
    level: z.enum(["auto", "beginner", "intermediate", "advanced"]).default("auto"),
    files: z.array(uploadSchema).max(3).default([]),
  }),
  async ({ topic, level: asked, files }, userId) => {
    if (topic.length < 2 && !files.length) throw new UserFacingError("כתבו על מה השיעור, או צרפו דף עבודה או תמונה");
    if (!(await aiConfigured())) throw new UserFacingError("כדי לבקש קובץ לימוד צריך מפתח AI (עמוד מפתחות AI שבתפריט).");
    const known = await loadEnglishLevel(userId);
    const level = asked === "auto" ? (known.level ?? "intermediate") : asked;
    const parts: AIContentPart[] = uploadsToParts(files);
    const ai = await getAI(userId);
    const { data, usage } = await ai.structured({
      system:
        "You are a patient English teacher for an Israeli middle-school student. You explain in clear, simple Hebrew and give examples in English. Be accurate; never invent rules, sources or video links. Do not include video slides.",
      messages: [
        {
          role: "user",
          content: [
            ...parts,
            {
              type: "text",
              text: `Write an interactive English lesson about: """${topic || "the attached material"}"""${files.length ? "\nBase the lesson on the attached worksheet/photo/file: teach exactly what it practices, and reuse its kind of exercises (with new sentences)." : ""}
Student level: ${LEVELS[level]} (${level}). ${levelForPrompt(known)}

How to teach (this matters most):
- Start from what the student already knows; one idea per slide; build up step by step.
- Explain in short, simple Hebrew, then show 2-3 English examples with the Hebrew meaning.
- Use an everyday analogy or a memory trick when it helps.
- For beginner: smaller steps, more examples, easy vocabulary. For advanced: exceptions, harder sentences, transfer to new contexts.
- If a topic score above is low, spend more slides and practice on it.

Structure, 12-18 slides: a title slide; 3-6 teaching slides (concept / table / steps); after every 2 teaching slides, a quick mcq that checks exactly what was just taught (with a clear "explain"); one concept slide with kicker "טיפים" holding practical tips; one "mistakes" slide with 3-5 mistakes Israeli students really make; practice: 1 fill (4-6 items), 1 match and 1 flashcards slide; finish with a summary slide.

${FORMAT}`,
            },
          ],
        },
      ],
      schema: DeckSchema,
      schemaName: "lesson_deck",
    });
    await recordUsage(userId, "lesson", usage);
    const lesson = sanitizeLesson({ id: "ai", title: data.title.trim().slice(0, 120) || topic.slice(0, 80) || "שיעור מהקובץ", slides: data.slides.slice(0, 30) as Slide[] });
    if (!lesson) throw new UserFacingError("ה-AI לא החזיר שיעור שלם (עם טעויות נפוצות ותרגול). נסו שוב או נסחו אחרת.");

    const mine = await db.select().from(subjects).where(eq(subjects.userId, userId)).orderBy(asc(subjects.createdAt));
    let subjectId = mine.find((s) => s.kind === "english")?.id;
    if (!subjectId) [{ id: subjectId }] = await db.insert(subjects).values({ userId, name: "אנגלית", kind: "english", color: "teal" }).returning({ id: subjects.id });

    const outline = lesson.slides.filter((s) => typeof s.title === "string").map((s) => `- ${s.title}`).join("\n");
    const [m] = await db
      .insert(materials)
      .values({ userId, type: "lesson", title: lesson.title, content: `# ${lesson.title}\n\nרמה: ${LEVELS[level]}${files.length ? `\nמבוסס על: ${files.map((f) => f.name).join(", ")}` : ""}\n\n${outline}`, data: { deck: lesson, deckLevel: level }, origin: "ai", subjectId })
      .returning({ id: materials.id });
    revalidatePath("/english");
    revalidatePath("/library");
    return { id: m.id };
  },
);

export const deleteLesson = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  await db.delete(materials).where(and(eq(materials.id, id), eq(materials.userId, userId), eq(materials.type, "lesson")));
  revalidatePath("/english");
  return { ok: true };
});
