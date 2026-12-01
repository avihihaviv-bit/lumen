"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { aiRouterSettings } from "@/db/schema";
import { authedAction } from "../action";
import { assertAdmin } from "../admin";
import { invalidateRouterSettings, router, routerSettings } from "../ai";
import { AIRouter } from "../ai/router/router";
import { buildProviders, PROVIDER_IDS } from "../ai/router/config";
import { dbSink } from "../ai/router/sink";
import { AIError } from "../ai/errors";

const providerId = z.enum(PROVIDER_IDS);

async function save(order: string[], disabled: string[]) {
  await db
    .insert(aiRouterSettings)
    .values({ id: 1, order, disabled })
    .onConflictDoUpdate({ target: aiRouterSettings.id, set: { order, disabled, updatedAt: new Date() } });
  invalidateRouterSettings();
  revalidatePath("/admin/ai");
}

export const moveProvider = authedAction(z.object({ id: providerId, dir: z.enum(["up", "down"]) }), async ({ id, dir }) => {
  await assertAdmin();
  const s = await routerSettings();
  const order = buildProviders({ order: s.order }).map((p) => p.adapter.id);
  const i = order.indexOf(id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= order.length) return;
  [order[i], order[j]] = [order[j], order[i]];
  await save(order, s.disabled);
});

export const setProviderEnabled = authedAction(z.object({ id: providerId, enabled: z.boolean() }), async ({ id, enabled }) => {
  await assertAdmin();
  const s = await routerSettings();
  const disabled = enabled ? s.disabled.filter((d) => d !== id) : [...new Set([...s.disabled, id])];
  await save(s.order, disabled);
});

export const resetKeyHealth = authedAction(z.object({ keyId: z.string().max(80).optional() }), async ({ keyId }) => {
  await assertAdmin();
  router.pool.reset(keyId);
  revalidatePath("/admin/ai");
});

/** Sends one tiny fixed prompt (no user data) through a single provider, using the shared key health. */
export const testProvider = authedAction(z.object({ id: providerId }), async ({ id }) => {
  await assertAdmin();
  const p = buildProviders().find((c) => c.adapter.id === id);
  if (!p || !p.keys.length) return { ok: false, message: "לא הוגדר מפתח לספק הזה" };
  const single = new AIRouter({ providers: () => [p], pool: router.pool, sink: dbSink, limits: { maxAttempts: 3 } });
  const t0 = Date.now();
  try {
    const r = await single.complete({ system: "Reply with the single word OK.", messages: [{ role: "user", content: "ping" }], effort: "low", maxTokens: 512 });
    revalidatePath("/admin/ai");
    return { ok: true, message: `ענה תוך ${Date.now() - t0}ms: ${r.text.trim().slice(0, 40)}` };
  } catch (e) {
    revalidatePath("/admin/ai");
    return { ok: false, message: e instanceof AIError ? `${e.code}: ${e.message.slice(0, 160)}` : "נכשל" };
  }
});
