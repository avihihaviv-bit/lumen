import "server-only";
import { desc, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiProviderEvents } from "@/db/schema";
import { router, routerSettings } from "../ai";
import { buildProviders, defaultOrder, keysFor, type ProviderId } from "../ai/router/config";
import { keyId } from "../ai/router/keys";

export async function getRouterOverview() {
  const settings = await routerSettings();
  const since = new Date(Date.now() - 864e5);
  const all = buildProviders({ order: settings.order }); // includes disabled ones, for display
  const [byProvider, byKey, recent] = await Promise.all([
    db
      .select({
        provider: aiProviderEvents.provider,
        total: sql<number>`count(*)::int`,
        ok: sql<number>`count(*) filter (where ${aiProviderEvents.ok})::int`,
        avgMs: sql<number>`coalesce(avg(${aiProviderEvents.latencyMs}) filter (where ${aiProviderEvents.ok}), 0)::int`,
        p95Ms: sql<number>`coalesce(percentile_cont(0.95) within group (order by ${aiProviderEvents.latencyMs}) filter (where ${aiProviderEvents.ok}), 0)::int`,
        rateLimited: sql<number>`count(*) filter (where ${aiProviderEvents.kind} = 'rate_limit')::int`,
        quota: sql<number>`count(*) filter (where ${aiProviderEvents.kind} = 'quota')::int`,
        auth: sql<number>`count(*) filter (where ${aiProviderEvents.kind} = 'auth')::int`,
        transient: sql<number>`count(*) filter (where ${aiProviderEvents.kind} = 'transient')::int`,
        tokensIn: sql<number>`coalesce(sum(${aiProviderEvents.inputTokens}), 0)::int`,
        tokensOut: sql<number>`coalesce(sum(${aiProviderEvents.outputTokens}), 0)::int`,
      })
      .from(aiProviderEvents)
      .where(gte(aiProviderEvents.createdAt, since))
      .groupBy(aiProviderEvents.provider),
    db
      .select({ keyId: aiProviderEvents.keyId, total: sql<number>`count(*)::int`, ok: sql<number>`count(*) filter (where ${aiProviderEvents.ok})::int` })
      .from(aiProviderEvents)
      .where(gte(aiProviderEvents.createdAt, since))
      .groupBy(aiProviderEvents.keyId),
    db.select().from(aiProviderEvents).orderBy(desc(aiProviderEvents.createdAt)).limit(60),
  ]);
  const stats = new Map(byProvider.map((r) => [r.provider, r]));
  const keyStats = new Map(byKey.map((r) => [r.keyId, r]));
  const lastOk = recent.find((e) => e.ok);
  const states = new Map(router.pool.all().map((s) => [s.id, s]));
  const now = Date.now();

  const providers = all.map((p, i) => {
    const id = p.adapter.id as ProviderId;
    const keys = keysFor(process.env, id).map((k, ki) => {
      const kid = keyId(id, k, ki);
      const st = states.get(kid);
      const status = !st ? "healthy" : router.pool.status(st);
      return {
        id: kid,
        status,
        cooldownSec: st && st.cooldownUntil > now ? Math.ceil((st.cooldownUntil - now) / 1000) : 0,
        reason: st?.authFailed ? "authentication failed" : st && st.cooldownUntil > now ? st.cooldownReason : undefined,
        lastError: st?.lastError,
        last24h: keyStats.get(kid)?.total ?? 0,
        ok24h: keyStats.get(kid)?.ok ?? 0,
        limit: p.dailyLimitPerKey,
      };
    });
    const enabled = !settings.disabled.includes(id);
    const healthyKeys = keys.filter((k) => k.status === "healthy").length;
    return {
      id,
      label: p.adapter.label,
      position: i + 1,
      enabled,
      configured: keys.length > 0,
      available: enabled && healthyKeys > 0,
      capabilities: p.adapter.capabilities,
      models: p.adapter.models,
      keys,
      stats: stats.get(id) ?? null,
    };
  });

  return {
    providers,
    envOrder: defaultOrder(),
    activeProvider: lastOk?.provider ?? null,
    activeModel: lastOk?.model ?? null,
    activeAt: lastOk?.createdAt ?? null,
    recent: recent.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
    totals: {
      requests: byProvider.reduce((a, r) => a + r.total, 0),
      ok: byProvider.reduce((a, r) => a + r.ok, 0),
    },
  };
}
