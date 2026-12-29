"use server";
import { ensureSchoolSubject } from "@/server/services/school-subjects";
import { PHYSICS_RULES } from "@/server/ai/prompts";
import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { materials, methodSessions, subjects, topics } from "@/db/schema";
import { authedAction, uuid, UserFacingError } from "../action";
import { getCurrentUser } from "../auth";
import { aiConfigured, getAI, recordUsage } from "../ai";
import { grantXp } from "../services/xp";
import { recordMasteryEvent } from "../services/mastery";
import { XP_RULES } from "@/lib/domain/gamification";
import { builtinLesson } from "@/lib/lessons/builtin";
import { baseLessonId, normalizeSlide, questionsOf, sanitizeLesson, sanitizePractice, sanitizeTest, slideProblems, type Lesson, type Slide } from "@/lib/lessons/types";
import { localDateISO } from "@/lib/dates";
import { LEVEL_TOPICS, PLACEMENT, scorePlacement } from "@/lib/domain/english-level";
import { levelForPrompt, loadEnglishLevel } from "../services/english-level";
import { uploadSchema, uploadsToParts } from "../uploads";
import type { AIContentPart } from "../ai/types";

const lessonId = z.string().trim().min(1).max(80).regex(/^[a-z0-9-]+$/i);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Today where the student is. */
const userToday = async () => localDateISO(new Date(), (await getCurrentUser())?.prefs.timezone ?? "Asia/Jerusalem");

/** Title of a lesson (a test uses its lesson's title, so both feed the same topic). */
async function lessonTitle(userId: string, id: string) {
  const base = baseLessonId(id);
  const b = builtinLesson(base);
  if (b && builtinLesson(id)) return b.title;
  if (!UUID.test(base)) return null;
  const [m] = await db.select({ title: materials.title, data: materials.data }).from(materials).where(and(eq(materials.id, base), eq(materials.userId, userId))).limit(1);
  if (!m || (base !== id && !(id.endsWith("-practice") ? m.data.practice : m.data.test))) return null;
  return m.title;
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
    await grantXp(userId, "lesson", `${id}:${await userToday()}`, XP_RULES.methodSession);
    revalidatePath("/english");
    revalidatePath("/tanakh");
    revalidatePath("/lashon");
    revalidatePath("/physics");
    revalidatePath("/math");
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
  await grantXp(userId, "placement", await userToday(), XP_RULES.methodSession);
  revalidatePath("/english");
  return r;
});

const LEVELS = { beginner: "מתחיל", intermediate: "בינוני", advanced: "מתקדם" } as const;

const SlideSchema = z.looseObject({ type: z.string() });
const DeckSchema = z.object({ title: z.string(), slides: z.array(SlideSchema) });
const DeckWithTestSchema = z.object({ title: z.string(), slides: z.array(SlideSchema), test: z.array(SlideSchema), practice: z.array(SlideSchema).optional() });
const PRACTICE_ASK = `Also write "practice": a separate practice sheet on the same material, only mcq and fill slides, 16-24 exercises in total (3-5 items in each fill), from easy to hard, all with NEW content (not the exercises of the slides or of the test). Every mcq has a "hint" and an "explain", every fill item a short "why".`;

const FORMAT = `Return JSON: {"title": string (Hebrew), "slides": Slide[]}. Use EXACTLY these fields (others are not shown):
- title {type:"title", kicker?, title, subtitle?}
- concept {type:"concept", kicker?, title, body?, points?: string[], note?} (note = a tip or memory trick shown in a box)
- table {type:"table", kicker?, title, headers: string[], rows: string[][] (every row as long as headers), note?}
- steps {type:"steps", kicker?, title, steps: [{label?, text}]} (revealed one by one)
- mcq {type:"mcq", kicker?, question, options: string[] (3-4), answer: number (0-based), explain (why it's right), hint (a nudge shown after a wrong try, without the answer)}
- fill {type:"fill", kicker?, title, items: [{before, answer: string | string[] (all accepted forms, e.g. contractions), after?, hint?, why?}]}
- match {type:"match", kicker?, title, pairs: [[left, right], ...] (4-6 pairs, every right side different)}
- flashcards {type:"flashcards", title, cards: [{front, back}] (6-10)}
- mistakes {type:"mistakes", title, items: [{wrong, right, why}]} (wrong/right are plain English sentences)
- summary {type:"summary", title, points: string[]}
Inline marks in any Hebrew text: **bold**, ==highlight==, [[English text]] (wrap EVERY English word or sentence inside Hebrew text in [[...]]; it becomes tap-to-hear).`;

/** What the physics deck generator is asked to write. */
function physicsLessonPrompt(topic: string, hasFiles: boolean, level: keyof typeof LEVELS) {
  return `Write an interactive physics lesson (in Hebrew) about: """${topic || "the attached material"}"""
${hasFiles ? `The student attached their class material (worksheet, questions, photo of the book). Base the lesson on it:
- teach exactly the topics, formulas and kinds of questions in it;
- include worked solutions ("steps" slides) for 2-3 of ITS OWN questions, fully solved with units — say clearly which question it is ("שאלה 3 מהדף");
- in the practice and in the test, use NEW numbers in the same kinds of questions (never copy its questions as test questions, and never present them as an official exam).
` : ""}Student: grade 8, gifted class. Level: ${LEVELS[level]} (${level}).

How to teach:
- Everyday situation first, then the definition, then the formula with every letter and its unit explained (a "table" slide: נוסחה | משמעות | יחידות).
- Every calculation as a "steps" slide: נתונים → מבוקש → נוסחה → הצבה (with units) → תשובה, plus a one-line sanity check.
- Put every formula, unit and number-with-unit inside [[...]] so it shows left-to-right, e.g. [[Ek = ½ · m · v²]], [[20 m/s]].
- Address the misconceptions in the rules above in the "mistakes" slide (wrong = a wrong statement or calculation, right = the correct one).
- Include 1-2 harder "challenge" questions for a gifted class (several steps, e.g. energy conservation to find a speed or height).
- Before you answer, recompute every number and check every mcq answer index and fill answer. Accept equivalent forms in fill answers ("0.5", ".5"). A wrong answer key is the worst possible mistake.

Structure, 14-22 slides: title; 4-8 teaching slides (concept / table / steps); after every 2 teaching slides a quick mcq on exactly what was just taught (with "explain" and a "hint"); one concept slide with kicker "טיפים"; one "mistakes" slide (4-6 items); practice: 1 fill whose items are calculations (before = the calculation in [[...]]-free plain text like "Ep = 2 kg · 10 N/kg · 3 m =", answer = the number only, after = the unit), 1 match and 1 flashcards slide; a formula-sheet table; summary.

Also write "test": a separate graded test on exactly what the lesson teaches, 14-20 questions: only mcq (one clearly correct answer, a short "explain" with the calculation) and fill (calculations, number-only answers). Mix concept questions and calculations; use g = 10 N/kg. No hints, no new material, nothing ambiguous.

${PRACTICE_ASK}

${FORMAT}
Note for physics: in "mistakes", wrong/right are Hebrew statements or calculations (not English sentences).
The whole answer: {"title", "slides", "test": Slide[], "practice": Slide[]}.`;
}

/** The student asks for a study file on a topic; the AI writes a full lesson deck at the level they chose. */
export const requestLesson = authedAction(
  z.object({
    topic: z.string().trim().max(300).default(""),
    level: z.enum(["auto", "beginner", "intermediate", "advanced"]).default("auto"),
    files: z.array(uploadSchema).max(3).default([]),
    subject: z.enum(["english", "physics"]).default("english"),
  }),
  async ({ topic, level: asked, files, subject }, userId) => {
    if (topic.length < 2 && !files.length) throw new UserFacingError("כתבו על מה השיעור, או צרפו דף עבודה או תמונה");
    if (!(await aiConfigured())) throw new UserFacingError("כדי לבקש קובץ לימוד צריך מפתח AI (עמוד מפתחות AI שבתפריט).");
    const known = await loadEnglishLevel(userId);
    // Physics: the student is in a gifted grade-8 class, so "auto" means advanced.
    const level = asked === "auto" ? (subject === "physics" ? "advanced" : (known.level ?? "intermediate")) : asked;
    const parts: AIContentPart[] = uploadsToParts(files);
    const ai = await getAI(userId);
    const physics = subject === "physics";
    const { data, usage } = await ai.structured({
      system: physics
        ? `You are an expert, patient physics teacher for an Israeli grade-8 student in a gifted class (כיתת מופת). You teach in clear Hebrew. Be exact: check every number, unit and answer key. Never invent sources or video links. Do not include video slides.\n\n${PHYSICS_RULES}`
        : "You are a patient English teacher for an Israeli middle-school student. You explain in clear, simple Hebrew and give examples in English. Be accurate; never invent rules, sources or video links. Do not include video slides.",
      messages: [
        {
          role: "user",
          content: [
            ...parts,
            {
              type: "text",
              text: physics ? physicsLessonPrompt(topic, files.length > 0, level) : `Write an interactive English lesson about: """${topic || "the attached material"}"""${files.length ? "\nBase the lesson on the attached worksheet/photo/file: teach exactly what it practices, and reuse its kind of exercises (with new sentences)." : ""}
Student level: ${LEVELS[level]} (${level}). ${levelForPrompt(known)}

How to teach (this matters most):
- Start from what the student already knows; one idea per slide; build up step by step.
- Explain in short, simple Hebrew, then show 2-3 English examples with the Hebrew meaning.
- Use an everyday analogy or a memory trick when it helps.
- For beginner: smaller steps, more examples, easy vocabulary. For advanced: exceptions, harder sentences, transfer to new contexts.
- If a topic score above is low, spend more slides and practice on it.
- Include at least one "which one is it?" question that makes the student tell similar forms apart.
- Before you answer, check every mcq answer index, every fill answer (and its accepted variants) and every match pair. A wrong answer key is the worst possible mistake.

Structure, 12-18 slides: a title slide; 3-6 teaching slides (concept / table / steps); after every 2 teaching slides, a quick mcq that checks exactly what was just taught (with a clear "explain"); one concept slide with kicker "טיפים" holding practical tips; one "mistakes" slide with 3-5 mistakes Israeli students really make; practice: 1 fill (4-6 items), 1 match and 1 flashcards slide; finish with a summary slide.

Also write "test": a separate graded test on exactly what the lesson teaches (every rule, form and word list it covers), 12-16 questions: only mcq (each with one clearly correct answer and a short "explain") and fill slides (3-6 items). No hints, no new material, no question that is ambiguous. Mix recognition, choosing the right form and finding the correct sentence.

${PRACTICE_ASK}

${FORMAT}
The whole answer: {"title", "slides", "test": Slide[], "practice": Slide[]}.`,
            },
          ],
        },
      ],
      schema: DeckWithTestSchema,
      schemaName: "lesson_deck_with_test",
    });
    await recordUsage(userId, "lesson", usage);
    const title = (t: string) => t.trim().slice(0, 120) || topic.slice(0, 80) || "שיעור מהקובץ";
    const raw: Lesson = { id: "ai", title: title(data.title), slides: (data.slides as Slide[]).slice(0, 30).map(normalizeSlide) };
    let lesson = sanitizeLesson(raw);
    const broken = raw.slides.map((s, i) => ({ i, p: slideProblems(s) })).filter((x) => x.p.length);
    // One repair round (sequential, only when needed): send the exact problems back instead of dropping content.
    if (!lesson || broken.length > 2) {
      const fix = await ai.structured({
        system: "You fix lesson decks so they follow the format exactly. Keep the teaching content; change only what is broken or missing.",
        messages: [
          {
            role: "user",
            content: `${FORMAT}\n\nThis deck has problems:\n${broken.map((x) => `- slide ${x.i + 1} (${raw.slides[x.i].type}): ${x.p.join(", ")}`).join("\n") || "- no slide fails, but it lacks a mistakes slide or practice"}\nRules: a mistakes slide and at least one fill/match/mcq are required.\nReturn the whole corrected deck.\n\n${JSON.stringify({ title: raw.title, slides: raw.slides })}`,
          },
        ],
        schema: DeckSchema,
        schemaName: "lesson_deck",
      });
      await recordUsage(userId, "lesson", fix.usage);
      const fixed = sanitizeLesson({ id: "ai", title: title(fix.data.title), slides: (fix.data.slides as Slide[]).slice(0, 30) });
      if (fixed && (!lesson || fixed.slides.length >= lesson.slides.length)) lesson = fixed;
    }
    if (!lesson) throw new UserFacingError("ה-AI לא החזיר שיעור שלם (עם טעויות נפוצות ותרגול). נסו שוב או נסחו אחרת.");

    let subjectId: string | undefined;
    if (physics) subjectId = await ensureSchoolSubject(userId, "פיזיקה");
    else {
      const mine = await db.select().from(subjects).where(eq(subjects.userId, userId)).orderBy(asc(subjects.createdAt));
      subjectId = mine.find((s) => s.kind === "english")?.id;
      if (!subjectId) [{ id: subjectId }] = await db.insert(subjects).values({ userId, name: "אנגלית", kind: "english", color: "teal" }).returning({ id: subjects.id });
    }

    // The test that goes with every lesson: built from the model's questions, wrapped in the same intro and ending as the built-in tests.
    const questions = (Array.isArray(data.test) ? (data.test as Slide[]) : []).slice(0, 20);
    const testOf = (qs: Slide[]) => sanitizeTest({
      id: "ai-test",
      title: `מבחן · ${lesson.title}`,
      slides: [
        { type: "title", kicker: "מבחן", title: lesson.title, subtitle: "בודקים מה באמת זוכרים" },
        { type: "concept", kicker: "לפני שמתחילים", title: "הוראות", points: ["בכל שאלה יש **ניסיון אחד** — אחרי הבחירה רואים את התשובה הנכונה", "**אין רמזים** במבחן", "שאלה שלא עניתם עליה נחשבת **טעות**", "בסוף: **ציון** ורשימה של מה שכדאי לחזור עליו"] },
        ...qs,
        { type: "summary", title: "סוף המבחן", points: ["עברו על מה שטעיתם בו, וחזרו לשקפים המתאימים במצגת"] },
      ],
    });
    const test = testOf(questions) ?? testOf(questionsOf(lesson));
    const practice = sanitizePractice({
      id: "ai-practice",
      title: `דף תרגול · ${lesson.title}`,
      slides: [
        { type: "title", kicker: "דף תרגול", title: lesson.title, subtitle: "הרבה תרגילים, מהקל לקשה" },
        ...(data.practice ?? []).slice(0, 24).map((s) => s as Slide),
        { type: "summary", title: "סיימתם את דף התרגול", points: ["מה שלא יצא: חוזרים לשקף המתאים במצגת ומנסים שוב"] },
      ],
    });
    const outline = lesson.slides.filter((s) => typeof s.title === "string").map((s) => `- ${s.title}`).join("\n");
    const [m] = await db
      .insert(materials)
      .values({ userId, type: "lesson", title: lesson.title, content: `# ${lesson.title}\n\nרמה: ${LEVELS[level]}${files.length ? `\nמבוסס על: ${files.map((f) => f.name).join(", ")}` : ""}\n\n${outline}`, data: { deck: lesson, deckLevel: level, ...(physics ? { deckSubject: "physics" as const } : {}), ...(test ? { test } : {}), ...(practice ? { practice } : {}) }, origin: "ai", subjectId })
      .returning({ id: materials.id });
    revalidatePath(physics ? "/physics" : "/english");
    revalidatePath("/library");
    return { id: m.id };
  },
);

export const deleteLesson = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  await db.delete(materials).where(and(eq(materials.id, id), eq(materials.userId, userId), eq(materials.type, "lesson")));
  revalidatePath("/english");
  revalidatePath("/physics");
  return { ok: true };
});
