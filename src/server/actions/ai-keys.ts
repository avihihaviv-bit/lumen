"use server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { userAiKeys } from "@/db/schema";
import { authedAction, UserFacingError } from "../action";
import { encryptSecret } from "../crypto";
import { deleteKeyCookie, setKeyCookie } from "../key-cookies";
import { userKeys } from "../ai";
import { AIRouter } from "../ai/router/router";
import { KeyPool } from "../ai/router/keys";
import { buildProviders, PROVIDER_IDS } from "../ai/router/config";
import { dbSink } from "../ai/router/sink";
import { AIError } from "../ai/errors";

const provider = z.enum(PROVIDER_IDS);

/** Lists which providers the user has a key for — only the last 4 characters, never the key. */
export const listMyKeys = authedAction(z.object({}), async (_, userId) => {
  const rows = await db.select({ provider: userAiKeys.provider, last4: userAiKeys.last4, createdAt: userAiKeys.createdAt }).from(userAiKeys).where(eq(userAiKeys.userId, userId));
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
});

export const saveMyKey = authedAction(
  z.object({ provider, key: z.string().trim().min(10, "המפתח קצר מדי").max(400, "המפתח ארוך מדי").regex(/^[\x21-\x7E]+$/, "המפתח מכיל תווים לא תקינים (רווחים או תווים בעברית)") }),
  async ({ provider, key }, userId) => {
    const enc = encryptSecret(key);
    const values = { userId, provider, ...enc, last4: key.slice(-4) };
    await db.insert(userAiKeys).values(values).onConflictDoUpdate({ target: [userAiKeys.userId, userAiKeys.provider], set: { ...enc, last4: key.slice(-4), createdAt: new Date() } });
    await setKeyCookie(provider, key);
    revalidatePath("/settings");
    revalidatePath("/ai-keys");
  },
);

export const deleteMyKey = authedAction(z.object({ provider }), async ({ provider }, userId) => {
  await db.delete(userAiKeys).where(and(eq(userAiKeys.userId, userId), eq(userAiKeys.provider, provider)));
  await deleteKeyCookie(provider);
  revalidatePath("/settings");
  revalidatePath("/ai-keys");
});

/** Sends one tiny fixed prompt (no user data) with the user's own key for that provider only. */
export const testMyKey = authedAction(z.object({ provider }), async ({ provider }, userId) => {
  const key = (await userKeys(userId))[provider];
  if (!key) throw new UserFacingError("לא נשמר מפתח לספק הזה");
  const p = buildProviders().find((c) => c.adapter.id === provider);
  if (!p) throw new UserFacingError("ספק לא מוכר");
  // Its own health record: a fresh test isn't blocked by an earlier cool-down, and doesn't reset the other keys.
  const single = new AIRouter({ providers: () => [{ ...p, keys: [key], dailyLimitPerKey: 0 }], pool: new KeyPool(), sink: dbSink, limits: { maxAttempts: 6 } });
  const t0 = Date.now();
  try {
    await single.complete({ system: "Reply with the single word OK.", messages: [{ role: "user", content: "ping" }], effort: "low", maxTokens: 512 });
    return { ok: true, message: `המפתח עובד (${Date.now() - t0}ms)` };
  } catch (e) {
    const code = e instanceof AIError ? e.code : "failed";
    const msg: Record<string, string> = {
      auth: "המפתח לא תקין או שאין לו הרשאה. בדקו שהעתקתם אותו במלואו.",
      rate_limited: "המפתח תקין אבל הגיע למגבלת קצב או מכסה. נסו שוב מאוחר יותר.",
      unavailable: "הספק לא זמין כרגע. נסו שוב בעוד רגע.",
    };
    // The provider's own error (never contains the key) helps tell a retired model from an outage.
    const detail = e instanceof Error ? (e.message.split("last: ")[1] ?? e.message).replace(/\s+/g, " ").slice(0, 200) : "";
    return { ok: false, message: msg[code] ? `${msg[code]}${detail ? ` (${detail})` : ""}` : detail || "הבדיקה נכשלה" };
  }
});
