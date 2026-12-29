"use server";
import { z } from "zod";
import { and, asc, desc, eq, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { materials, notebookPages, notebooks, subjects } from "@/db/schema";
import { authedAction, uuid, UserFacingError } from "../action";
import { NOTEBOOK_COLOR_KEYS, NOTEBOOK_STICKERS, PAGE_MAX, PAPERS, type NotebookColor, type Paper } from "@/lib/notebooks";
import { markdownToHtml } from "@/lib/notebook-content";
import { sameSubject, schoolSubject } from "@/lib/school-subjects";

const cover = z.object({
  title: z.string().trim().min(1, "כתבו שם למחברת").max(60, "עד 60 תווים"),
  subtitle: z.string().trim().max(60).default(""),
  color: z.enum(NOTEBOOK_COLOR_KEYS as [NotebookColor, ...NotebookColor[]]),
  emoji: z.string().refine((e) => (NOTEBOOK_STICKERS as readonly string[]).includes(e)).default(""),
  paper: z.enum(Object.keys(PAPERS) as [Paper, ...Paper[]]).default("lines"),
  subjectId: uuid.nullish(),
});

async function ownNotebook(userId: string, id: string) {
  const [n] = await db.select({ id: notebooks.id }).from(notebooks).where(and(eq(notebooks.id, id), eq(notebooks.userId, userId)));
  if (!n) throw new UserFacingError("המחברת לא נמצאה");
}

async function ownSubject(userId: string, id: string | null | undefined) {
  if (!id) return null;
  const [s] = await db.select({ id: subjects.id }).from(subjects).where(and(eq(subjects.id, id), eq(subjects.userId, userId)));
  return s?.id ?? null;
}

/** A new notebook, opened on its first (empty) page. */
export const createNotebook = authedAction(cover, async (input, userId) => {
  const subjectId = await ownSubject(userId, input.subjectId);
  const [n] = await db.insert(notebooks).values({ ...input, subjectId, userId }).returning({ id: notebooks.id });
  await db.insert(notebookPages).values({ userId, notebookId: n.id, position: 0 });
  revalidatePath("/notebooks");
  return { id: n.id };
});

/** Changes the cover: name, color, sticker, paper. */
export const updateNotebook = authedAction(cover.extend({ id: uuid }), async ({ id, ...input }, userId) => {
  await ownNotebook(userId, id);
  const subjectId = await ownSubject(userId, input.subjectId);
  await db.update(notebooks).set({ ...input, subjectId, updatedAt: new Date() }).where(and(eq(notebooks.id, id), eq(notebooks.userId, userId)));
  revalidatePath("/notebooks");
  revalidatePath(`/notebooks/${id}`);
  return { ok: true };
});

export const deleteNotebook = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  await db.delete(notebooks).where(and(eq(notebooks.id, id), eq(notebooks.userId, userId)));
  revalidatePath("/notebooks");
  return { ok: true };
});

/** Adds an empty page at the end. */
export const addPage = authedAction(z.object({ notebookId: uuid }), async ({ notebookId }, userId) => {
  await ownNotebook(userId, notebookId);
  const [{ last }] = await db.select({ last: max(notebookPages.position) }).from(notebookPages).where(eq(notebookPages.notebookId, notebookId));
  const [p] = await db
    .insert(notebookPages)
    .values({ userId, notebookId, position: (last ?? -1) + 1 })
    .returning({ id: notebookPages.id, title: notebookPages.title, content: notebookPages.content, updatedAt: notebookPages.updatedAt });
  await db.update(notebooks).set({ updatedAt: new Date() }).where(eq(notebooks.id, notebookId));
  return { ...p, updatedAt: p.updatedAt.toISOString() };
});

const PAGE_VIEW = { id: notebookPages.id, title: notebookPages.title, content: notebookPages.content, updatedAt: notebookPages.updatedAt };

/** The pages of the notebook that holds this page, in order, locked so two changes of order don't mix. */
async function pagesAround(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], userId: string, id: string) {
  const [p] = await tx.select().from(notebookPages).where(and(eq(notebookPages.id, id), eq(notebookPages.userId, userId)));
  if (!p) throw new UserFacingError("הדף לא נמצא");
  await tx.select({ id: notebooks.id }).from(notebooks).where(eq(notebooks.id, p.notebookId)).for("update");
  const ids = (await tx.select({ id: notebookPages.id }).from(notebookPages).where(eq(notebookPages.notebookId, p.notebookId)).orderBy(asc(notebookPages.position), asc(notebookPages.createdAt))).map((x) => x.id);
  return { p, ids };
}

/** A copy of a page, right after it. */
export const duplicatePage = authedAction(z.object({ id: uuid }), async ({ id }, userId) =>
  db.transaction(async (tx) => {
    const { p, ids } = await pagesAround(tx, userId, id);
    const at = ids.indexOf(id) + 1;
    const title = p.title.trim() ? `${p.title.trim().slice(0, 112)} (עותק)` : "";
    const [copy] = await tx.insert(notebookPages).values({ userId, notebookId: p.notebookId, title, content: p.content, position: at }).returning(PAGE_VIEW);
    for (let k = 0; k < ids.length; k++) await tx.update(notebookPages).set({ position: k < at ? k : k + 1 }).where(eq(notebookPages.id, ids[k]));
    await tx.update(notebooks).set({ updatedAt: new Date() }).where(eq(notebooks.id, p.notebookId));
    return { ...copy, updatedAt: copy.updatedAt.toISOString() };
  }),
);

/** Moves a page one place back or forward in its notebook. */
export const movePage = authedAction(z.object({ id: uuid, step: z.union([z.literal(1), z.literal(-1)]) }), async ({ id, step }, userId) =>
  db.transaction(async (tx) => {
    const { ids } = await pagesAround(tx, userId, id);
    const at = ids.indexOf(id);
    const to = at + step;
    if (to < 0 || to >= ids.length) return { moved: false };
    [ids[at], ids[to]] = [ids[to], ids[at]];
    for (let k = 0; k < ids.length; k++) await tx.update(notebookPages).set({ position: k }).where(eq(notebookPages.id, ids[k]));
    return { moved: true };
  }),
);

/** Deletes a page; the last page of a notebook is emptied instead, so a notebook always has a page. */
export const deletePage = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  const [p] = await db.select({ notebookId: notebookPages.notebookId }).from(notebookPages).where(and(eq(notebookPages.id, id), eq(notebookPages.userId, userId)));
  if (!p) throw new UserFacingError("הדף לא נמצא");
  return db.transaction(async (tx) => {
    // One at a time per notebook: two deletes at once must not leave it without pages.
    await tx.select({ id: notebooks.id }).from(notebooks).where(eq(notebooks.id, p.notebookId)).for("update");
    const pages = await tx.select({ id: notebookPages.id }).from(notebookPages).where(eq(notebookPages.notebookId, p.notebookId));
    if (pages.length <= 1) {
      await tx.update(notebookPages).set({ title: "", content: "", updatedAt: new Date() }).where(eq(notebookPages.id, id));
      return { emptied: true };
    }
    await tx.delete(notebookPages).where(eq(notebookPages.id, id));
    return { emptied: false };
  });
});

/**
 * Copies a library material (a lesson summary, notes…) into a new page of the notebook of its subject.
 * The notebook is created if the student doesn't have one for that subject yet.
 */
export const materialToNotebook = authedAction(z.object({ materialId: uuid }), async ({ materialId }, userId) => {
  const [m] = await db
    .select({ title: materials.title, content: materials.content, subjectId: materials.subjectId })
    .from(materials)
    .where(and(eq(materials.id, materialId), eq(materials.userId, userId)));
  if (!m) throw new UserFacingError("החומר לא נמצא");
  // The page title is the material's title, so a first heading that repeats it is dropped.
  const lines = m.content.trim().split("\n");
  const head = /^#{1,6}\s+(.*)$/.exec(lines[0] ?? "");
  if (head && sameSubject(head[1].replace(/[*_:]/g, ""), m.title)) lines.shift();
  const text = markdownToHtml(lines.join("\n"));
  if (text.length > PAGE_MAX) throw new UserFacingError("החומר ארוך מדי בשביל דף אחד");
  if (!text) throw new UserFacingError("אין בחומר טקסט להעתיק");

  const subject = m.subjectId ? (await db.select({ id: subjects.id, name: subjects.name, color: subjects.color }).from(subjects).where(and(eq(subjects.id, m.subjectId), eq(subjects.userId, userId))))[0] : undefined;
  const title = subject?.name ?? "מחברת כללית";
  const mine = await db.select({ id: notebooks.id, subjectId: notebooks.subjectId, title: notebooks.title }).from(notebooks).where(eq(notebooks.userId, userId)).orderBy(desc(notebooks.updatedAt));
  let notebookId = (subject && mine.find((n) => n.subjectId === subject.id)?.id) ?? mine.find((n) => sameSubject(n.title, title))?.id;
  let created = false;
  if (!notebookId) {
    const color = (subject && (NOTEBOOK_COLOR_KEYS as string[]).includes(subject.color) ? subject.color : "indigo") as NotebookColor;
    const emoji = schoolSubject(title)?.emoji ?? "";
    [{ id: notebookId }] = await db
      .insert(notebooks)
      .values({ userId, subjectId: subject?.id ?? null, title, color, emoji: (NOTEBOOK_STICKERS as readonly string[]).includes(emoji) ? emoji : "" })
      .returning({ id: notebooks.id });
    created = true;
  }
  // A new notebook comes with no pages here; otherwise reuse a still-empty last page.
  const pages = await db.select({ id: notebookPages.id, title: notebookPages.title, content: notebookPages.content, position: notebookPages.position }).from(notebookPages).where(eq(notebookPages.notebookId, notebookId)).orderBy(asc(notebookPages.position));
  const last = pages.at(-1);
  let pageId: string;
  if (last && !last.title.trim() && !last.content.trim()) {
    await db.update(notebookPages).set({ title: m.title.slice(0, 120), content: text, updatedAt: new Date() }).where(eq(notebookPages.id, last.id));
    pageId = last.id;
  } else {
    [{ id: pageId }] = await db.insert(notebookPages).values({ userId, notebookId, title: m.title.slice(0, 120), content: text, position: (last?.position ?? -1) + 1 }).returning({ id: notebookPages.id });
  }
  await db.update(notebooks).set({ updatedAt: new Date() }).where(eq(notebooks.id, notebookId));
  revalidatePath("/notebooks");
  return { notebookId, pageId, notebook: title, created };
});
