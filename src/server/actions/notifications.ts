"use server";
import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { authedAction, uuid } from "../action";
import { listNotifications } from "../services/notifications";

export const fetchNotifications = authedAction(z.object({}), async (_, userId) => {
  const rows = await listNotifications(userId, 20);
  return rows.map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, href: n.href, read: !!n.readAt, createdAt: n.createdAt.toISOString() }));
});

export const markAllRead = authedAction(z.object({}), async (_, userId) => {
  await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
});

export const markRead = authedAction(z.object({ id: uuid }), async ({ id }, userId) => {
  await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.id, id), eq(notifications.userId, userId), isNull(notifications.readAt)));
});
