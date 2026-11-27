import "server-only";
import { and, count, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { aiUsage } from "@/db/schema";
import { anthropicProvider } from "./anthropic";
import { AIError } from "./errors";
import type { AIProvider, Usage } from "./types";

/** Swap providers here; the rest of the app only depends on the AIProvider interface. */
const provider: AIProvider = anthropicProvider;

export function aiConfigured() {
  return provider.isConfigured();
}

const DAILY_LIMIT = Number(process.env.AI_DAILY_REQUEST_LIMIT || 150);

/**
 * Returns the provider after checking configuration and the per-user daily cap.
 * Call `recordUsage` after each successful request.
 */
export async function getAI(userId: string): Promise<AIProvider> {
  if (!provider.isConfigured()) throw new AIError("not_configured");
  const since = new Date(Date.now() - 864e5);
  const [{ n }] = await db
    .select({ n: count() })
    .from(aiUsage)
    .where(and(eq(aiUsage.userId, userId), gte(aiUsage.createdAt, since)));
  if (n >= DAILY_LIMIT) throw new AIError("usage_limit");
  return provider;
}

export async function recordUsage(userId: string, feature: string, usage: Usage) {
  await db.insert(aiUsage).values({ userId, feature, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens });
}

export { AIError } from "./errors";
export type * from "./types";
