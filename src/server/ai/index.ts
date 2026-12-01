import "server-only";
import { and, count, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { aiRouterSettings, aiUsage } from "@/db/schema";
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

/** True when at least one provider has a key configured. */
export function aiConfigured() {
  return PROVIDER_IDS.some((id) => keysFor(process.env, id).length > 0);
}

const DAILY_LIMIT = Number(process.env.AI_DAILY_REQUEST_LIMIT || 150);

/**
 * Returns the AI router after checking configuration and the per-user daily cap.
 * Call `recordUsage` after each successful request.
 */
export async function getAI(userId: string): Promise<AIProvider> {
  if (!aiConfigured()) throw new AIError("not_configured");
  const since = new Date(Date.now() - 864e5);
  const [{ n }] = await db
    .select({ n: count() })
    .from(aiUsage)
    .where(and(eq(aiUsage.userId, userId), gte(aiUsage.createdAt, since)));
  if (n >= DAILY_LIMIT) throw new AIError("usage_limit");
  return router;
}

export async function recordUsage(userId: string, feature: string, usage: Usage) {
  await db.insert(aiUsage).values({ userId, feature, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens });
}

export { AIError } from "./errors";
export type * from "./types";
