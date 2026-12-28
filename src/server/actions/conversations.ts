"use server";
import { z } from "zod";
import { and, asc, desc, eq, exists } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { conversations, materials, messages } from "@/db/schema";
import { authedAction, uuid, UserFacingError } from "../action";

export const getConversation = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  const [c] = await db.select().from(conversations).where(and(eq(conversations.id, id), eq(conversations.userId, userId)));
  if (!c) throw new UserFacingError("השיחה לא נמצאה");
  const msgs = await db.select().from(messages).where(eq(messages.conversationId, id)).orderBy(asc(messages.createdAt));
  return { conversation: c, messages: msgs.map((m) => ({ id: m.id, role: m.role as "user" | "assistant", content: m.content, attachments: m.attachments.map((a) => a.name) })) };
});

export const listConversations = authedAction(z.object({ kind: z.enum(["tutor", "coach", "feynman"]) }), async ({ kind }, userId) => {
  const rows = await db
    .select({ id: conversations.id, title: conversations.title, updatedAt: conversations.updatedAt })
    .from(conversations)
    // A conversation whose first question got no answer is empty, and there is nothing to open in it.
    .where(and(eq(conversations.userId, userId), eq(conversations.kind, kind), exists(db.select({ id: messages.id }).from(messages).where(eq(messages.conversationId, conversations.id)))))
    .orderBy(desc(conversations.updatedAt))
    .limit(50);
  return rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }));
});

export const deleteConversation = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  await db.delete(conversations).where(and(eq(conversations.id, id), eq(conversations.userId, userId)));
  revalidatePath("/tutor");
});

/** Saves a conversation transcript to the learning library. */
export const saveConversationToLibrary = authedAction(z.object({ id: uuid, title: z.string().trim().max(200).optional() }), async ({ id, title }, userId) => {
  const [c] = await db.select().from(conversations).where(and(eq(conversations.id, id), eq(conversations.userId, userId)));
  if (!c) throw new UserFacingError("השיחה לא נמצאה");
  const msgs = await db.select().from(messages).where(eq(messages.conversationId, id)).orderBy(asc(messages.createdAt));
  if (!msgs.length) throw new UserFacingError("השיחה ריקה");
  const content = msgs.map((m) => `### ${m.role === "user" ? "אני" : "Lumen"}\n\n${m.content}`).join("\n\n---\n\n");
  const [mat] = await db
    .insert(materials)
    .values({ userId, type: "conversation", title: title || c.title || "שיחה עם המורה", content, subjectId: c.subjectId, topicId: c.topicId, origin: "ai", data: { conversationId: id } })
    .returning();
  revalidatePath("/library");
  return { id: mat.id };
});
