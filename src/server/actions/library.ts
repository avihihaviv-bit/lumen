"use server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { exams, folders, materials, methodSessions } from "@/db/schema";
import { authedAction, optionalUuid, uuid, UserFacingError } from "../action";
import { assertSubject, assertTopic } from "../ownership";
import { getAI, recordUsage, aiConfigured } from "../ai";
import { TEACHING_PRINCIPLES } from "../ai/context";
import { uploadSchema, uploadsToParts } from "../uploads";
import { generateFlashcards } from "../services/generate";
import { grantXp, evaluateAchievements } from "../services/xp";
import { XP_RULES } from "@/lib/domain/gamification";
import { getCurrentUser } from "../auth";

const typeEnum = z.enum(["lesson", "summary", "note", "cornell", "video", "link", "conversation", "research", "document"]);
const cornell = z.object({ cues: z.string().max(10000), notes: z.string().max(40000), keywords: z.string().max(4000), summary: z.string().max(10000) });

const materialInput = z.object({
  type: typeEnum,
  title: z.string().trim().min(1, "נא להזין כותרת").max(200),
  content: z.string().max(200000).default(""),
  sourceUrl: z.string().url("קישור לא תקין").max(2000).regex(/^https?:\/\//i, "הקישור צריך להתחיל ב-https://").nullish().or(z.literal("").transform(() => null)),
  subjectId: optionalUuid,
  topicId: optionalUuid,
  examId: optionalUuid,
  folderId: optionalUuid,
  cornell: cornell.optional(),
});

async function refs(userId: string, input: { subjectId?: string | null; topicId?: string | null; examId?: string | null; folderId?: string | null }) {
  const topic = await assertTopic(userId, input.topicId);
  const subjectId = topic?.subjectId ?? input.subjectId ?? null;
  await assertSubject(userId, subjectId);
  if (input.examId) {
    const [e] = await db.select({ id: exams.id }).from(exams).where(and(eq(exams.id, input.examId), eq(exams.userId, userId)));
    if (!e) throw new UserFacingError("המבחן לא נמצא");
  }
  if (input.folderId) {
    const [f] = await db.select({ id: folders.id }).from(folders).where(and(eq(folders.id, input.folderId), eq(folders.userId, userId)));
    if (!f) throw new UserFacingError("התיקייה לא נמצאה");
  }
  return { subjectId, topicId: topic?.id ?? null, examId: input.examId ?? null, folderId: input.folderId ?? null };
}

function cornellToMarkdown(c: z.infer<typeof cornell>) {
  return `## שאלות מפתח\n${c.cues}\n\n## הערות\n${c.notes}\n\n## מילות מפתח\n${c.keywords}\n\n## סיכום\n${c.summary}`;
}

export const createMaterial = authedAction(materialInput, async (input, userId) => {
  const r = await refs(userId, input);
  const content = input.type === "cornell" && input.cornell ? cornellToMarkdown(input.cornell) : input.content;
  const [m] = await db
    .insert(materials)
    .values({ userId, type: input.type, title: input.title, content, sourceUrl: input.sourceUrl ?? null, ...r, data: input.cornell ? { cornell: input.cornell } : {}, origin: "user" })
    .returning();
  let xp = 0;
  // An empty form isn't studying: XP only for notes that were really written.
  if (input.type === "cornell" && input.cornell && `${input.cornell.notes}${input.cornell.cues}${input.cornell.summary}`.trim().length >= 40) {
    await db.insert(methodSessions).values({ userId, method: "cornell", topicId: r.topicId, input: "", result: { materialId: m.id } });
    xp = await grantXp(userId, "method_session", `cornell:${m.id}`, XP_RULES.methodSession);
    const u = await getCurrentUser();
    if (u) await evaluateAchievements(userId, u.prefs.timezone);
  }
  revalidatePath("/library");
  return { id: m.id, xp };
});

export const updateMaterial = authedAction(materialInput.extend({ id: uuid }), async ({ id, ...input }, userId) => {
  const r = await refs(userId, input);
  const [existing] = await db.select().from(materials).where(and(eq(materials.id, id), eq(materials.userId, userId)));
  if (!existing) throw new UserFacingError("החומר לא נמצא");
  const content = input.type === "cornell" && input.cornell ? cornellToMarkdown(input.cornell) : input.content;
  await db
    .update(materials)
    .set({ type: input.type, title: input.title, content, sourceUrl: input.sourceUrl ?? null, ...r, data: input.cornell ? { ...existing.data, cornell: input.cornell } : { ...existing.data, cornell: undefined }, updatedAt: new Date() })
    .where(eq(materials.id, id));
  revalidatePath("/library");
  revalidatePath(`/library/${id}`);
});

export const deleteMaterial = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  // The client navigates away; revalidating here would re-render the deleted item's page mid-navigation.
  await db.delete(materials).where(and(eq(materials.id, id), eq(materials.userId, userId)));
});

export const moveMaterial = authedAction(z.object({ id: uuid, folderId: optionalUuid }), async ({ id, folderId }, userId) => {
  if (folderId) await refs(userId, { folderId });
  await db.update(materials).set({ folderId: folderId ?? null }).where(and(eq(materials.id, id), eq(materials.userId, userId)));
  revalidatePath("/library");
});

export const createFolder = authedAction(z.object({ name: z.string().trim().min(1, "נא להזין שם").max(80) }), async ({ name }, userId) => {
  const [f] = await db.insert(folders).values({ userId, name }).returning();
  revalidatePath("/library");
  return f;
});
export const renameFolder = authedAction(z.object({ id: uuid, name: z.string().trim().min(1).max(80) }), async ({ id, name }, userId) => {
  await db.update(folders).set({ name }).where(and(eq(folders.id, id), eq(folders.userId, userId)));
  revalidatePath("/library");
});
export const deleteFolder = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  await db.delete(folders).where(and(eq(folders.id, id), eq(folders.userId, userId)));
  revalidatePath("/library");
});

const plainName = (file: string) => file.replace(/\.[a-z0-9]{1,5}$/i, "").trim().slice(0, 200) || "מסמך";

async function ownedMaterial(userId: string, id: string) {
  const [m] = await db.select().from(materials).where(and(eq(materials.id, id), eq(materials.userId, userId)));
  if (!m) throw new UserFacingError("החומר לא נמצא");
  return m;
}

/** AI: turn an uploaded document/image into a structured study note (kept as text in the library). */
export const importDocument = authedAction(
  z.object({ files: z.array(uploadSchema).min(1).max(3), title: z.string().trim().max(200).optional(), subjectId: optionalUuid, topicId: optionalUuid, folderId: optionalUuid }),
  async (input, userId) => {
    const r = await refs(userId, input);
    const textOnly = input.files.every((f) => f.mediaType.startsWith("text/") || /\.(md|txt|csv)$/i.test(f.name));
    if (textOnly) {
      const content = input.files.map((f) => (input.files.length > 1 ? `## ${f.name}\n\n${f.data}` : f.data)).join("\n\n");
      if (content.length > 200000) throw new UserFacingError("הטקסט ארוך מדי: אפשר עד 200,000 תווים בחומר אחד. חלקו אותו לכמה קבצים.");
      const [m] = await db.insert(materials).values({ userId, type: "document", title: input.title || plainName(input.files[0].name), content, ...r, origin: "user" }).returning();
      revalidatePath("/library");
      return { id: m.id };
    }
    if (!(await aiConfigured())) throw new UserFacingError("ייבוא PDF ותמונות דורש AI (לחילוץ הטקסט). אפשר לייבא קובצי טקסט, או להדביק את התוכן כהערה.");
    const ai = await getAI(userId);
    const parts = uploadsToParts(input.files);
    const { text, usage } = await ai.complete({
      system: `אתה מחלץ ומארגן חומרי לימוד. ${TEACHING_PRINCIPLES}`,
      messages: [
        {
          role: "user",
          content: [
            ...parts,
            {
              type: "text",
              text: "חלץ את התוכן הלימודי מהקבצים המצורפים והפוך אותו לסיכום לימודי מסודר ב-Markdown, בשפת המקור. שמור על כל המידע החשוב (הגדרות, נוסחאות, תאריכים, דוגמאות). אל תוסיף מידע שאינו בקבצים. אם חלק לא קריא — ציין זאת. התחל בשורה '# ' עם כותרת מתאימה.",
            },
          ],
        },
      ],
      maxTokens: 16000,
    });
    await recordUsage(userId, "import", usage);
    const title = input.title || text.match(/^#\s+(.+)$/m)?.[1]?.replace(/[*_`]+/g, "").trim().slice(0, 200) || plainName(input.files[0].name);
    const [m] = await db.insert(materials).values({ userId, type: "document", title, content: text, ...r, origin: "ai" }).returning();
    revalidatePath("/library");
    return { id: m.id };
  },
);

export const summarizeMaterial = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  const m = await ownedMaterial(userId, id);
  if (!m.content.trim()) throw new UserFacingError("אין תוכן לסכם");
  const ai = await getAI(userId);
  const { text, usage } = await ai.complete({
    system: `אתה כותב סיכומי לימוד מצוינים. ${TEACHING_PRINCIPLES}`,
    messages: [{ role: "user", content: `סכם את החומר הבא לסיכום לימודי תמציתי: רעיונות מרכזיים, הגדרות, דוגמה אחת, וטעויות נפוצות. התבסס רק על החומר.\n\n"""${m.content.slice(0, 80000)}"""` }],
  });
  await recordUsage(userId, "summary", usage);
  const [s] = await db
    .insert(materials)
    .values({ userId, type: "summary", title: `סיכום: ${m.title}`.slice(0, 200), content: text, subjectId: m.subjectId, topicId: m.topicId, examId: m.examId, folderId: m.folderId, origin: "ai" })
    .returning();
  revalidatePath("/library");
  return { id: s.id };
});

export const cardsFromMaterial = authedAction(z.object({ id: uuid, count: z.number().int().min(3).max(30).default(10) }), async ({ id, count }, userId) => {
  const m = await ownedMaterial(userId, id);
  if (!m.content.trim()) throw new UserFacingError("אין תוכן ליצירת כרטיסיות");
  const cards = await generateFlashcards(userId, { count, language: "auto", source: { text: m.content } });
  return { cards, subjectId: m.subjectId, topicId: m.topicId };
});
