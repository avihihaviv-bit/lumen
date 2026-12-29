"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { flashcards, materials, researchSources } from "@/db/schema";
import { authedAction, optionalUuid, UserFacingError } from "../action";
import { assertSubject, assertTopic } from "../ownership";
import { aiConfigured, getAI, recordUsage } from "../ai";
import { TEACHING_PRINCIPLES } from "../ai/context";
import { uploadSchema, uploadsToParts } from "../uploads";
import { createQuizWithAttempt } from "../services/quiz";
import { grantXp, evaluateAchievements } from "../services/xp";
import { getCurrentUser } from "../auth";
import { parseNumber } from "@/lib/domain/grading";
import { XP_RULES } from "@/lib/domain/gamification";

const LessonSchema = z.object({
  title: z.string(),
  objectives: z.array(z.string()),
  sections: z.array(z.object({ heading: z.string(), body: z.string() })),
  examples: z.array(z.object({ problem: z.string(), solution: z.string() })),
  commonMistakes: z.array(z.string()),
  uncertain: z.array(z.string()),
  videos: z.array(z.object({ title: z.string(), url: z.string() })),
  flashcards: z.array(z.object({ front: z.string(), back: z.string() })),
  questions: z.array(
    z.object({
      type: z.enum(["mcq", "tf", "numeric", "open"]),
      prompt: z.string(),
      options: z.array(z.string()),
      answer: z.string(),
      explanation: z.string(),
      difficulty: z.enum(["easy", "medium", "hard", "exam"]),
    }),
  ),
});

const isVideo = (u: string) => /youtube\.com\/watch|youtu\.be\/|youtube\.com\/shorts|vimeo\.com\/\d+/.test(u);

export const runResearch = authedAction(
  z.object({
    request: z.string().trim().min(5, "תארו מה תרצו ללמוד").max(4000),
    links: z.array(z.string().url("קישור לא תקין").max(2000).regex(/^https?:\/\//i, "קישור צריך להתחיל ב-https://")).max(8).default([]),
    text: z.string().max(60000).default(""),
    files: z.array(uploadSchema).max(3).default([]),
    subjectId: optionalUuid,
    topicId: optionalUuid,
    makeCards: z.boolean().default(true),
    makeQuiz: z.boolean().default(true),
  }),
  async (input, userId) => {
    if (!(await aiConfigured())) throw new UserFacingError("מרכז המחקר דורש AI עם חיפוש ברשת (מפתח AI בהגדרות). בלי זה לא ניתן לבצע מחקר — ולא נעמיד פנים שבוצע.");
    const topic = await assertTopic(userId, input.topicId);
    const subjectId = input.subjectId ?? topic?.subjectId ?? null;
    const subject = await assertSubject(userId, subjectId);
    const ai = await getAI(userId);
    const parts = uploadsToParts(input.files);

    // ── Step 1: research with real web search (sources come only from tool results).
    const userLinks = input.links.length ? `\n\nקישורים שהתלמיד סיפק (קרא אותם עם web_fetch אם רלוונטי):\n${input.links.map((l) => `- ${l}`).join("\n")}` : "";
    const userText = input.text.trim() ? `\n\nחומר שהתלמיד סיפק:\n"""${input.text}"""` : "";
    const research = await ai.research({
      system: `אתה חוקר חינוכי שמכין חומר לימוד לתלמיד ישראלי. ${TEACHING_PRINCIPLES}
תהליך העבודה:
1. הבן את הבקשה וזהה אילו תתי-נושאים נדרשים.
2. חפש מקורות חינוכיים אמינים (אתרי אוניברסיטאות, משרד החינוך, Khan Academy, אנציקלופדיות, ספרי לימוד פתוחים). חפש גם סרטון הסבר אחד או שניים אם קיימים.
3. השווה בין מקורות. כשיש סתירה או חוסר ודאות — ציין זאת במפורש.
4. כתוב סיכום מחקר מפורט בעברית, עם הפניות למקורות שמצאת.
אסור להמציא מקורות, כתובות, סרטונים, ציטוטים או ממצאי מחקר. השתמש רק במה שמופיע בתוצאות החיפוש.`,
      messages: [{ role: "user", content: [...parts, { type: "text", text: `בקשת התלמיד: ${input.request}${subject ? `\nמקצוע: ${subject.name}` : ""}${topic ? `\nנושא: ${topic.name}` : ""}${userLinks}${userText}` }] }],
      maxSearches: 6,
      allowFetch: input.links.length > 0,
      maxTokens: 16000,
    });
    await recordUsage(userId, "research", research.usage);
    if (!research.text.trim()) throw new UserFacingError("המחקר לא החזיר תוכן. נסו לנסח את הבקשה אחרת.");

    const knownUrls = new Set([...research.sources.map((s) => s.url), ...input.links]);
    const sourceList = research.sources.map((s, i) => `[${i + 1}] ${s.title} — ${s.url}`).join("\n");

    // ── Step 2: structured lesson built from the research notes.
    const { data: lesson, usage } = await ai.structured({
      system: `אתה מורה מומחה שבונה שיעור מובנה בעברית מתוך סיכום מחקר. ${TEACHING_PRINCIPLES}`,
      messages: [
        {
          role: "user",
          content: `בקשת התלמיד: ${input.request}\n\nסיכום המחקר:\n"""${research.text.slice(0, 60000)}"""\n\nמקורות שנמצאו בפועל:\n${sourceList || "(לא בוצע חיפוש ברשת)"}\n${input.links.length ? `קישורי התלמיד:\n${input.links.join("\n")}` : ""}

בנה שיעור:
- title, objectives (3-5 מטרות למידה)
- sections: הסבר מדורג מהבסיס למתקדם. בגוף הטקסט הפנה למקורות כ-[1], [2] לפי המספור למעלה.
- examples: 2-4 דוגמאות עם פתרון מלא.
- commonMistakes: טעויות נפוצות ואיך להימנע מהן.
- uncertain: טענות שלא אומתו במקורות או שיש עליהן מחלוקת (או רשימה ריקה).
- videos: רק סרטונים שכתובתם מופיעה ברשימות למעלה. אם אין — רשימה ריקה. אסור להמציא קישורים.
- flashcards: 8-12 כרטיסיות.
- questions: 6-8 שאלות תרגול מגוונות (mcq: 4 אפשרויות ו-answer = אינדקס; tf: "true"/"false"; numeric: מספר בלבד; open: תשובה לדוגמה).`,
        },
      ],
      schema: LessonSchema,
      schemaName: "lesson",
      effort: "high",
      maxTokens: 24000,
    });
    await recordUsage(userId, "lesson", usage);

    // Never keep a video URL that didn't come from real search results or the student.
    const videos = lesson.videos.filter((v) => knownUrls.has(v.url) && isVideo(v.url));
    const content = [
      lesson.objectives.length ? `## מטרות למידה\n${lesson.objectives.map((o) => `- ${o}`).join("\n")}` : "",
      ...lesson.sections.map((s) => `## ${s.heading}\n${s.body}`),
      lesson.examples.length ? `## דוגמאות\n${lesson.examples.map((e, i) => `### דוגמה ${i + 1}\n${e.problem}\n\n**פתרון:** ${e.solution}`).join("\n\n")}` : "",
      lesson.commonMistakes.length ? `## טעויות נפוצות\n${lesson.commonMistakes.map((m) => `- ${m}`).join("\n")}` : "",
      videos.length ? `## סרטונים מומלצים\n${videos.map((v) => `- [${v.title}](${v.url})`).join("\n")}` : "",
      !research.searchAvailable ? "> שימו לב: השיעור נבנה ללא חיפוש ברשת (החיפוש מושבת בשרת), ולכן אין לו מקורות חיצוניים." : "",
      research.searchAvailable && research.sources.length === 0 ? "> שימו לב: החיפוש לא החזיר מקורות לבקשה הזו. התייחסו לתוכן כהסבר כללי שכדאי לאמת." : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const [mat] = await db
      .insert(materials)
      .values({
        userId,
        type: "research",
        title: lesson.title.slice(0, 200) || input.request.slice(0, 200),
        content,
        subjectId,
        topicId: topic?.id ?? null,
        origin: "research",
        data: { lesson: { objectives: lesson.objectives, sections: lesson.sections, examples: lesson.examples, commonMistakes: lesson.commonMistakes, uncertain: lesson.uncertain } },
      })
      .returning();

    const allSources = [
      ...research.sources.map((s) => ({ url: s.url, title: s.title, citedText: s.citedText.slice(0, 2000), kind: isVideo(s.url) ? "video" : "web" })),
      ...input.links.filter((l) => !research.sources.some((s) => s.url === l)).map((l) => ({ url: l, title: l, citedText: "", kind: isVideo(l) ? "video" : "user" })),
    ];
    if (allSources.length) await db.insert(researchSources).values(allSources.map((s) => ({ ...s, userId, materialId: mat.id })));

    let cardCount = 0;
    if (input.makeCards && lesson.flashcards.length) {
      const cards = lesson.flashcards.filter((c) => c.front.trim() && c.back.trim()).slice(0, 20);
      if (cards.length) {
        await db.insert(flashcards).values(cards.map((c) => ({ userId, front: c.front.slice(0, 2000), back: c.back.slice(0, 4000), subjectId, topicId: topic?.id ?? null, materialId: mat.id, source: "research" })));
        cardCount = cards.length;
      }
    }
    let quizAttemptId: string | null = null;
    if (input.makeQuiz) {
      const qs = lesson.questions
        .map((raw) => {
          const q = { ...raw, answer: raw.type === "tf" ? raw.answer.trim().toLowerCase() : raw.answer.trim() };
          if (q.type === "mcq") {
            const idx = Number(q.answer);
            if (q.options.length < 2 || !Number.isInteger(idx) || idx < 0 || idx >= q.options.length) return null;
          }
          if (q.type === "tf" && !["true", "false"].includes(q.answer)) return null;
          if (q.type === "numeric" && parseNumber(q.answer) === null) return null;
          return { ...q, options: q.type === "mcq" ? q.options : [], topicId: topic?.id ?? null, topicLabel: lesson.title.slice(0, 60), cognitiveLevel: "understand" as const };
        })
        .filter((q): q is NonNullable<typeof q> => q !== null);
      if (qs.length) quizAttemptId = await createQuizWithAttempt(userId, { title: `בוחן: ${lesson.title}`.slice(0, 200), mode: "practice", subjectId, topicIds: topic ? [topic.id] : [], difficulty: "mixed", timeLimitSec: null, source: "ai" }, qs);
    }

    await grantXp(userId, "research", mat.id, XP_RULES.research);
    const u = await getCurrentUser();
    if (u) await evaluateAchievements(userId, u.prefs.timezone);
    revalidatePath("/library");
    return { materialId: mat.id, sources: allSources.length, searches: research.searches, searchAvailable: research.searchAvailable, cards: cardCount, quizAttemptId, droppedVideos: lesson.videos.length - videos.length };
  },
);
