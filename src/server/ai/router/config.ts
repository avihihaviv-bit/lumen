import { anthropicAdapter } from "../anthropic";
import { geminiAdapter } from "./gemini";
import { openAICompatAdapter } from "./openai-compat";
import type { ProviderAdapter, ProviderConfig, Tier } from "./types";

/**
 * Provider configuration comes ONLY from server environment variables
 * (or a secret manager that injects them). Keys are never sent to the browser.
 *
 *   <P>_API_KEYS   comma-separated keys (or <P>_API_KEY for one)
 *   <P>_MODELS_SMALL / _MEDIUM / _LARGE   comma-separated models per tier
 *   <P>_DAILY_LIMIT_PER_KEY   max requests per key per 24h (0 = unlimited)
 *   AI_PROVIDER_ORDER   priority order, e.g. "gemini,groq,openrouter,anthropic"
 */
export const PROVIDER_IDS = ["anthropic", "gemini", "groq", "openrouter"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

const list = (v: string | undefined) =>
  (v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

export function keysFor(env: NodeJS.ProcessEnv, id: ProviderId): string[] {
  const P = id.toUpperCase();
  return [...new Set([...list(env[`${P}_API_KEYS`]), ...list(env[`${P}_API_KEY`])])];
}

function models(env: NodeJS.ProcessEnv, id: ProviderId, defaults: Record<Tier, string[]>): Record<Tier, string[]> {
  const P = id.toUpperCase();
  const pick = (t: Tier) => {
    const v = list(env[`${P}_MODELS_${t.toUpperCase()}`]);
    return v.length ? v : defaults[t];
  };
  return { small: pick("small"), medium: pick("medium"), large: pick("large") };
}

/** Defaults — model catalogs change; override per tier with env vars. A model that 404s falls through to the next. */
const DEFAULT_MODELS: Record<ProviderId, Record<Tier, string[]>> = {
  anthropic: { small: ["claude-haiku-5-5"], medium: ["claude-sonnet-5-5"], large: ["claude-opus-5-5"] },
  gemini: { small: ["gemini-2.5-flash-lite", "gemini-2.5-flash"], medium: ["gemini-2.5-flash"], large: ["gemini-2.5-pro", "gemini-2.5-flash"] },
  groq: { small: ["llama-3.1-8b-instant"], medium: ["llama-3.3-70b-versatile"], large: ["openai/gpt-oss-120b", "llama-3.3-70b-versatile"] },
  openrouter: {
    small: ["google/gemini-2.5-flash-lite", "openai/gpt-4o-mini"],
    medium: ["google/gemini-2.5-flash", "openai/gpt-4o-mini"],
    large: ["google/gemini-2.5-pro", "meta-llama/llama-3.3-70b-instruct"],
  },
};

export function buildAdapter(id: ProviderId, env: NodeJS.ProcessEnv = process.env, fetchImpl?: typeof fetch): ProviderAdapter {
  switch (id) {
    case "anthropic": {
      // Backwards compatible: AI_MODEL (if set) pins one model for every tier, as before.
      const pinned = env.AI_MODEL ? { small: [env.AI_MODEL], medium: [env.AI_MODEL], large: [env.AI_MODEL] } : DEFAULT_MODELS.anthropic;
      return anthropicAdapter(models(env, id, pinned));
    }
    case "gemini":
      return geminiAdapter({ models: models(env, id, DEFAULT_MODELS.gemini), baseUrl: env.GEMINI_BASE_URL || undefined, fetchImpl });
    case "groq":
      return openAICompatAdapter({
        id: "groq",
        label: "Groq",
        baseUrl: env.GROQ_BASE_URL || "https://api.groq.com/openai/v1",
        models: models(env, id, DEFAULT_MODELS.groq),
        // Groq vision/PDF support depends on the model, so attachments go elsewhere.
        capabilities: { stream: true, structured: true, images: false, pdf: false, webSearch: false },
        jsonMode: true,
        fetchImpl,
      });
    case "openrouter":
      return openAICompatAdapter({
        id: "openrouter",
        label: "OpenRouter",
        baseUrl: env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1",
        models: models(env, id, DEFAULT_MODELS.openrouter),
        capabilities: { stream: true, structured: true, images: true, pdf: true, webSearch: false },
        jsonMode: false,
        extraHeaders: { "X-Title": "Lumen" },
        fetchImpl,
      });
  }
}

export function defaultOrder(env: NodeJS.ProcessEnv = process.env): ProviderId[] {
  const fromEnv = list(env.AI_PROVIDER_ORDER).filter((p): p is ProviderId => (PROVIDER_IDS as readonly string[]).includes(p));
  const rest = PROVIDER_IDS.filter((p) => !fromEnv.includes(p));
  return [...fromEnv, ...rest];
}

/** Ordered provider configs with admin overrides applied (order + disabled). */
export function buildProviders(opts: { env?: NodeJS.ProcessEnv; order?: string[]; disabled?: string[]; fetchImpl?: typeof fetch } = {}): ProviderConfig[] {
  const env = opts.env ?? process.env;
  const base = defaultOrder(env);
  const order = opts.order?.length ? [...opts.order.filter((p): p is ProviderId => base.includes(p as ProviderId)), ...base.filter((p) => !opts.order!.includes(p))] : base;
  return order
    .filter((id) => !opts.disabled?.includes(id))
    .map((id) => ({
      adapter: buildAdapter(id, env, opts.fetchImpl),
      keys: keysFor(env, id),
      dailyLimitPerKey: Number(env[`${id.toUpperCase()}_DAILY_LIMIT_PER_KEY`] || 0),
    }));
}
