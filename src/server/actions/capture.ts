"use server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { materials } from "@/db/schema";
import { authedAction, optionalUuid, uuid, UserFacingError } from "../action";
import { assertSubject } from "../ownership";
import { ensureSchoolSubject } from "../services/school-subjects";
import { aiConfigured, getAI, recordUsage } from "../ai";
import { TEACHING_PRINCIPLES } from "../ai/context";
import { AIError } from "../ai/errors";
import { grantXp } from "../services/xp";
import { XP_RULES } from "@/lib/domain/gamification";
import { youtubeId } from "@/lib/youtube";

const NOTES_FORMAT = `כתוב סיכום לימודי מעולה ב-Markdown, בשפת המקור של החומר:
- התחל בשורה '# ' עם כותרת.
- "## בקצרה": 3-5 שורות של הרעיון המרכזי.
- חלקים עם כותרות '##', נקודות קצרות, **מושגים מודגשים**, ואימוג'י אחד בתחילת כל כותרת חלק.
- טבלה אחת לפחות כשיש מה להשוות (Markdown table).
- נוסחאות כטקסט רגיל בתוך \`קוד\`.
- "## מושגי מפתח": רשימת מונח – הגדרה.
- "## לבדוק את עצמי": 3 שאלות פתוחות (בלי תשובות).
התבסס רק על החומר. אל תמציא עובדות, מקורות או מספרים. אם משהו לא ברור בחומר — כתוב שזה לא ברור.`;

/** Turns a lecture transcript, pasted text or a YouTube video into structured study notes in the library. */
export const notesFromSource = authedAction(
  z.object({
    kind: z.enum(["lecture", "text", "youtube"]),
    text: z.string().max(200_000).default(""),
    url: z.string().trim().max(500).default(""),
    title: z.string().trim().max(200).default(""),
    subjectId: optionalUuid,
    /** A school subject the student does not have yet: it is added to their subjects. */
    subjectName: z.string().trim().max(60).optional(),
  }),
  async ({ kind, text, url, title, subjectId: sid, subjectName }, userId) => {
    if (!(await aiConfigured())) throw new UserFacingError("כדי להפוך את זה לסיכום צריך מפתח AI (עמוד מפתחות AI שבתפריט).");
    let subjectId = sid;
    if (subjectId) await assertSubject(userId, subjectId);
    else if (subjectName) subjectId = await ensureSchoolSubject(userId, subjectName);
    const ai = await getAI(userId);
    let content: string;
    let usage;
    if (kind === "youtube") {
      const id = youtubeId(url);
      if (!id) throw new UserFacingError("זה לא נראה כמו קישור ל-YouTube");
      const watch = `https://www.youtube.com/watch?v=${id}`;
      try {
        ({ text: content, usage } = await ai.complete({
          system: `אתה צופה בסרטון לימודי ומסכם אותו לתלמיד. ${TEACHING_PRINCIPLES}`,
          messages: [{ role: "user", content: [{ type: "youtube", url: watch }, { type: "text", text: `${NOTES_FORMAT}\nבסוף הוסף "## רגעים בסרטון": 3-6 נקודות עם זמן (mm:ss) ומה נלמד שם — רק אם אתה בטוח בזמן.` }] }],
          maxTokens: 12000,
        }));
      } catch (e) {
        if (e instanceof AIError && (e.code === "no_provider" || e.code === "not_configured"))
          throw new UserFacingError("סיכום סרטון YouTube עובד רק עם מפתח Gemini. הוסיפו מפתח Gemini בעמוד מפתחות AI.");
        throw e;
      }
      url = watch;
    } else {
      if (text.trim().length < 80) throw new UserFacingError(kind === "lecture" ? "התמלול קצר מדי. הקליטו עוד קצת." : "הדביקו לפחות כמה משפטים.");
      ({ text: content, usage } = await ai.complete({
        system: `אתה מסכם ${kind === "lecture" ? "שיעורים מוקלטים (תמלול אוטומטי, עלולות להיות בו שגיאות שמיעה — תקן לפי ההקשר רק כשזה ברור)" : "חומרי לימוד"} לתלמיד. ${TEACHING_PRINCIPLES}`,
        messages: [{ role: "user", content: `${NOTES_FORMAT}\n\nהחומר:\n"""${text.slice(0, 120_000)}"""` }],
        maxTokens: 12000,
      }));
    }
    await recordUsage(userId, kind === "youtube" ? "youtube_notes" : kind === "lecture" ? "lecture_notes" : "notes", usage);
    if (kind !== "youtube" && text.length > 120_000) content += "\n\n> שימו לב: החומר ארוך, והסיכום מבוסס על 120,000 התווים הראשונים שלו.";
    const heading = content.match(/^#\s+(.+)$/m)?.[1]?.replace(/[*_`]+/g, "").trim();
    const [m] = await db
      .insert(materials)
      .values({
        userId,
        type: kind === "youtube" ? "video" : "summary",
        title: (title || heading || (kind === "lecture" ? "סיכום שיעור" : "סיכום")).slice(0, 200),
        content,
        sourceUrl: kind === "youtube" ? url : null,
        data: kind === "lecture" ? { transcript: text.slice(0, 200_000) } : {},
        subjectId: subjectId ?? null,
        origin: "ai",
      })
      .returning({ id: materials.id });
    await grantXp(userId, "capture", m.id, XP_RULES.methodSession);
    revalidatePath("/library");
    return { id: m.id };
  },
);

async function owned(userId: string, id: string) {
  const [m] = await db.select().from(materials).where(and(eq(materials.id, id), eq(materials.userId, userId))).limit(1);
  if (!m) throw new UserFacingError("החומר לא נמצא");
  if (!m.content.trim()) throw new UserFacingError("אין בחומר הזה תוכן");
  return m;
}

const PodcastSchema = z.object({
  title: z.string(),
  chapters: z.array(z.object({ title: z.string(), lines: z.array(z.object({ host: z.string(), text: z.string() })) })),
});

/** A short two-host conversation that reviews the material, for listening on the go. Generated once and kept. */
export const podcastFromMaterial = authedAction(z.object({ id: uuid, regenerate: z.boolean().default(false) }), async ({ id, regenerate }, userId) => {
  const m = await owned(userId, id);
  if (m.data.podcast && !regenerate) return m.data.podcast;
  if (!(await aiConfigured())) throw new UserFacingError("כדי ליצור פודקאסט צריך מפתח AI (עמוד מפתחות AI שבתפריט).");
  const ai = await getAI(userId);
  const { data, usage } = await ai.structured({
    system: `אתה כותב תסריט לפודקאסט לימודי קצר בעברית מדוברת, בין שני מגישים: A (מורה סבלנית שמסבירה) ו-B (תלמיד סקרן ששואל, טועה לפעמים ומתוקן). ${TEACHING_PRINCIPLES}`,
    messages: [
      {
        role: "user",
        content: `כתוב פודקאסט של 4-6 דקות שמסביר את החומר הבא. 3-5 פרקים עם כותרת; בכל פרק 4-10 שורות קצרות (משפט או שניים לשורה), host הוא "A" או "B". כלול דוגמה, טעות נפוצה אחת שמתוקנת, וסיכום קצר בפרק האחרון. מונחים באנגלית השאר באנגלית. התבסס רק על החומר.\n\n"""${m.content.slice(0, 60_000)}"""`,
      },
    ],
    schema: PodcastSchema,
    schemaName: "podcast",
  });
  await recordUsage(userId, "podcast", usage);
  const podcast = {
    title: data.title.trim().slice(0, 150) || m.title,
    chapters: data.chapters
      .slice(0, 8)
      .map((c) => ({ title: c.title.trim().slice(0, 120), lines: c.lines.slice(0, 20).map((l) => ({ host: (l.host.trim().toUpperCase().startsWith("B") ? "B" : "A") as "A" | "B", text: l.text.trim().slice(0, 600) })).filter((l) => l.text) }))
      .filter((c) => c.lines.length),
  };
  if (!podcast.chapters.length) throw new UserFacingError("ה-AI לא החזיר תסריט. נסו שוב.");
  await db.update(materials).set({ data: { ...m.data, podcast }, updatedAt: new Date() }).where(eq(materials.id, m.id));
  revalidatePath(`/library/${m.id}`);
  return podcast;
});

/** Answers a question using only this material (and says so when the answer isn't in it). */
export const askMaterial = authedAction(
  z.object({
    id: uuid,
    question: z.string().trim().min(2, "כתבו שאלה").max(2000),
    history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(8000) })).max(12).default([]),
  }),
  async ({ id, question, history }, userId) => {
    const m = await owned(userId, id);
    if (!(await aiConfigured())) throw new UserFacingError("כדי לשאול שאלות צריך מפתח AI (עמוד מפתחות AI שבתפריט).");
    const ai = await getAI(userId);
    const { text, usage } = await ai.complete({
      system: `אתה עוזר לתלמיד להבין חומר לימודי מסוים. ענה בקצרה ובבהירות, בשפה שבה נשאלת השאלה. התבסס על החומר שלמטה. אם התשובה לא נמצאת בחומר — אמור זאת במפורש, ורק אז הוסף הסבר כללי מסומן "(מחוץ לחומר)". ${TEACHING_PRINCIPLES}\n\nהחומר: "${m.title}"\n"""${m.content.slice(0, 60_000)}"""`,
      messages: [...history, { role: "user", content: question }],
      maxTokens: 2000,
    });
    await recordUsage(userId, "ask_material", usage);
    return { answer: text };
  },
);
