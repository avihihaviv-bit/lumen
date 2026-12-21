import "server-only";
import { cache } from "react";
import { and, count, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { aiRouterSettings, aiUsage, userAiKeys } from "@/db/schema";
import { getCurrentUser } from "../auth";
import { decryptSecret } from "../crypto";
import { keyCookies } from "../key-cookies";
import { AIError } from "./errors";
import { AIRouter } from "./router/router";
import { buildProviders, keysFor, PROVIDER_IDS } from "./router/config";
import { dbSink } from "./router/sink";
import type { AIProvider, Usage } from "./types";

let settingsCache: { order: string[]; disabled: string[]; at: number } | null = null;

/** Admin routing overrides, cached for 30s. */
export async function routerSettings() {
  if (settingsCache && Date.now() - settingsCache.at < 30_000) return settingsCache;
  let order: string[] = [];
  let disabled: string[] = [];
  try {
    const [row] = await db.select().from(aiRouterSettings).where(eq(aiRouterSettings.id, 1));
    order = row?.order ?? [];
    disabled = row?.disabled ?? [];
  } catch {
    /* table missing or DB down: fall back to env defaults */
  }
  settingsCache = { order, disabled, at: Date.now() };
  return settingsCache;
}
export function invalidateRouterSettings() {
  settingsCache = null;
}

const g = globalThis as unknown as { __aiRouter?: AIRouter };
/** One router per server instance so key health (cool-downs, auth failures) is shared across requests. */
export const router: AIRouter = (g.__aiRouter ??= new AIRouter({
  providers: async () => {
    const s = await routerSettings();
    return buildProviders({ order: s.order, disabled: s.disabled });
  },
  sink: dbSink,
}));

/** Which providers the user saved a key for, with the last 4 characters only (for the UI). */
export async function savedKeyList(userId: string) {
  const rows = await db.select({ provider: userAiKeys.provider, last4: userAiKeys.last4 }).from(userAiKeys).where(eq(userAiKeys.userId, userId));
  for (const [provider, c] of Object.entries(await keyCookies(PROVIDER_IDS))) if (!rows.some((r) => r.provider === provider)) rows.push({ provider, last4: c.last4 });
  return rows;
}

/** The user's own keys (decrypted, server-side only), cached per request. */
export const userKeys = cache(async (userId: string): Promise<Partial<Record<string, string>>> => {
  try {
    const rows = await db.select().from(userAiKeys).where(eq(userAiKeys.userId, userId));
    const out: Partial<Record<string, string>> = {};
    for (const r of rows) {
      const k = decryptSecret(r);
      if (k) out[r.provider] = k;
    }
    // Demo mode: keys also live in encrypted cookies, because each server instance has its own memory.
    for (const [p, c] of Object.entries(await keyCookies(PROVIDER_IDS))) out[p] ??= c.key;
    return out;
  } catch {
    return {};
  }
});

const serverHasKeys = () => PROVIDER_IDS.some((id) => keysFor(process.env, id).length > 0);

/** True when the current user can use AI: their own key, or a key configured on the server. */
export async function aiConfigured() {
  if (serverHasKeys()) return true;
  const u = await getCurrentUser();
  if (!u) return false;
  return Object.keys(await userKeys(u.id)).length > 0;
}

/** Providers for one user: their own key first for each provider, then the server's keys. */
async function providersFor(userId: string) {
  const [s, own] = await Promise.all([routerSettings(), userKeys(userId)]);
  return buildProviders({ order: s.order, disabled: s.disabled }).map((p) => {
    const mine = own[p.adapter.id];
    return mine ? { ...p, keys: [mine, ...p.keys.filter((k) => k !== mine)], dailyLimitPerKey: 0 } : p;
  });
}

const DAILY_LIMIT = Number(process.env.AI_DAILY_REQUEST_LIMIT || 150);

/**
 * Returns the AI router after checking configuration and the per-user daily cap.
 * Call `recordUsage` after each successful request.
 */
export async function getAI(userId: string): Promise<AIProvider> {
  const own = await userKeys(userId);
  const hasOwn = Object.keys(own).length > 0;
  if (!hasOwn && !serverHasKeys()) throw new AIError("not_configured");
  // A user's own keys are used only for that user's requests; key health is shared.
  const userRouter = hasOwn ? new AIRouter({ providers: () => providersFor(userId), pool: router.pool, sink: dbSink }) : router;
  // The daily cap protects the server's keys; users on their own keys aren't capped by us.
  if (hasOwn) return userRouter;
  const since = new Date(Date.now() - 864e5);
  const [{ n }] = await db
    .select({ n: count() })
    .from(aiUsage)
    .where(and(eq(aiUsage.userId, userId), gte(aiUsage.createdAt, since)));
  if (n >= DAILY_LIMIT) throw new AIError("usage_limit");
  return userRouter;
}

export async function recordUsage(userId: string, feature: string, usage: Usage) {
  await db.insert(aiUsage).values({ userId, feature, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens });
}

export { AIError } from "./errors";
export type * from "./types";
