import type { z } from "zod";
import type { CompleteOptions, ResearchSource, Usage } from "../types";

/** Why a provider call failed — drives retry / failover decisions. */
export type FailureKind =
  | "auth" // 401/403, invalid or revoked key → disable this key, never retry it
  | "rate_limit" // 429 short-term → cool down this key, try another
  | "quota" // daily/monthly quota exhausted → long cool-down for this key
  | "transient" // 5xx, 503, network, timeout → retry with backoff, then fail over
  | "model_unavailable" // 404 / model decommissioned → try next model / provider
  | "bad_request" // 400 we caused → don't hammer other providers with it
  | "too_large" // context / payload too big → another provider may accept it
  | "invalid_response" // malformed / schema-invalid output → fail over
  | "refused"; // safety refusal → stop, never shop around for a different answer

export class ProviderError extends Error {
  constructor(
    public kind: FailureKind,
    message: string,
    public status?: number,
    public retryAfterMs?: number,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

export type Tier = "small" | "medium" | "large";
export type Op = "complete" | "stream" | "structured" | "research";

export type Capabilities = {
  stream: boolean;
  structured: boolean;
  images: boolean;
  pdf: boolean;
  webSearch: boolean;
  /** Can watch a YouTube link directly. */
  youtube?: boolean;
};

export type CallContext = { apiKey: string; model: string; signal?: AbortSignal };

export type StructuredOpts<T> = CompleteOptions & { schema: z.ZodType<T>; schemaName: string };
export type ResearchOpts = CompleteOptions & { maxSearches: number; allowFetch?: boolean };

/** One AI vendor. Adapters translate between the app's format and the vendor API; they never retry. */
export interface ProviderAdapter {
  id: string;
  label: string;
  capabilities: Capabilities;
  /** Models per tier, tried in order (a model that 404s falls through to the next). */
  models: Record<Tier, string[]>;
  complete(ctx: CallContext, opts: CompleteOptions): Promise<{ text: string; usage: Usage }>;
  stream(ctx: CallContext, opts: CompleteOptions, onText: (d: string) => void): Promise<{ text: string; usage: Usage }>;
  structured<T>(ctx: CallContext, opts: StructuredOpts<T>): Promise<{ data: T; usage: Usage }>;
  /** Models this key can use right now (used when every configured model is gone). */
  listModels?(apiKey: string): Promise<string[]>;
  research?(ctx: CallContext, opts: ResearchOpts): Promise<{ text: string; sources: ResearchSource[]; searches: number; searchAvailable?: boolean; usage: Usage }>;
}

export type ProviderConfig = {
  adapter: ProviderAdapter;
  keys: string[];
  /** Max requests per key per 24h (0 = unlimited). The router stops using a key before the provider would refuse it. */
  dailyLimitPerKey: number;
};

export type RouterEvent = {
  op: Op;
  provider: string;
  keyId: string;
  model: string;
  tier: Tier;
  ok: boolean;
  kind?: FailureKind;
  status?: number;
  latencyMs: number;
  attempt: number;
  usage?: Usage;
  message?: string;
};

export interface EventSink {
  record(e: RouterEvent): void | Promise<void>;
  /** Requests made with this key in the last 24h (for daily quotas). */
  countLast24h?(provider: string, keyId: string): Promise<number>;
}
