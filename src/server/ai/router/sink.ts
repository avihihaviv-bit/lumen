import "server-only";
import { and, count, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { aiProviderEvents } from "@/db/schema";
import type { EventSink, RouterEvent } from "./types";

const counts = new Map<string, { n: number; at: number }>();

/** Persists routing events (no content, no user id) and logs a structured line per call. */
export const dbSink: EventSink = {
  async record(e: RouterEvent) {
    // Structured log line — searchable in Vercel/host logs. Never includes prompts or keys.
    const line = { at: new Date().toISOString(), scope: "ai-router", op: e.op, provider: e.provider, key: e.keyId, model: e.model, tier: e.tier, ok: e.ok, kind: e.kind, status: e.status, ms: e.latencyMs, attempt: e.attempt };
    if (e.ok) console.info(JSON.stringify(line));
    else console.warn(JSON.stringify({ ...line, msg: e.message }));
    const c = counts.get(e.keyId);
    if (c) c.n++;
    await db.insert(aiProviderEvents).values({
      op: e.op,
      provider: e.provider,
      keyId: e.keyId,
      model: e.model,
      tier: e.tier,
      ok: e.ok,
      kind: e.kind ?? null,
      status: e.status ?? null,
      latencyMs: e.latencyMs,
      attempt: e.attempt,
      inputTokens: e.usage?.inputTokens ?? null,
      outputTokens: e.usage?.outputTokens ?? null,
      message: e.message?.slice(0, 300) ?? null,
    });
  },
  /** Cached for 60s to avoid a query per call; local increments keep it current in between. */
  async countLast24h(provider: string, keyId: string) {
    const c = counts.get(keyId);
    if (c && Date.now() - c.at < 60_000) return c.n;
    const [r] = await db
      .select({ n: count() })
      .from(aiProviderEvents)
      .where(and(eq(aiProviderEvents.provider, provider), eq(aiProviderEvents.keyId, keyId), gte(aiProviderEvents.createdAt, new Date(Date.now() - 864e5))));
    counts.set(keyId, { n: r.n, at: Date.now() });
    return r.n;
  },
};
