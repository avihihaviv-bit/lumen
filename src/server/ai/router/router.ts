import { AIError, type AIErrorCode } from "../errors";
import type { AIProvider, CompleteOptions, ResearchResult, Usage } from "../types";
import { backoffDelay, sleep as defaultSleep } from "./backoff";
import { classifyTier, requiredMedia } from "./complexity";
import { KeyPool } from "./keys";
import { pickModels } from "./discover";
import { ProviderError, type CallContext, type EventSink, type FailureKind, type Op, type ProviderAdapter, type ProviderConfig, type ResearchOpts, type StructuredOpts } from "./types";

export type RouterLimits = {
  /** Hard cap on provider calls for one request (all providers, keys, models and retries). */
  maxAttempts: number;
  /** Retries of the same key+model on transient errors before moving on. */
  maxTransientRetries: number;
  /** Give up after this long, even if attempts remain. */
  deadlineMs: number;
  /** Default cool-downs when the provider gives no Retry-After. */
  rateLimitCooldownMs: number;
  quotaCooldownMs: number;
  transientCooldownMs: number;
  /** Max time we'll wait in place for a Retry-After before moving on instead. */
  maxInlineWaitMs: number;
};

/** Replacement models found at runtime, per provider and tier (per server instance). */
const learnedModels = new Map<string, string[]>();

export const DEFAULT_LIMITS: RouterLimits = {
  maxAttempts: 8,
  maxTransientRetries: 2,
  deadlineMs: 240_000,
  rateLimitCooldownMs: 30_000,
  quotaCooldownMs: 60 * 60_000,
  transientCooldownMs: 15_000,
  maxInlineWaitMs: 5_000,
};

const TO_APP_CODE: Record<FailureKind, AIErrorCode> = {
  auth: "auth",
  rate_limit: "rate_limited",
  quota: "rate_limited",
  transient: "unavailable",
  model_unavailable: "unavailable",
  bad_request: "failed",
  too_large: "too_large",
  invalid_response: "invalid_response",
  refused: "refused",
};

export function toProviderError(e: unknown): ProviderError {
  if (e instanceof ProviderError) return e;
  if (e instanceof AIError) {
    const map: Partial<Record<AIErrorCode, FailureKind>> = {
      auth: "auth",
      rate_limited: "rate_limit",
      timeout: "transient",
      network: "transient",
      unavailable: "transient",
      too_large: "too_large",
      invalid_response: "invalid_response",
      refused: "refused",
    };
    return new ProviderError(map[e.code] ?? "bad_request", e.message);
  }
  const msg = e instanceof Error ? e.message : String(e);
  // Network-level failures (fetch TypeError, aborts on timeout) are transient.
  return new ProviderError("transient", msg);
}

type RouterDeps = {
  /** Enabled providers in priority order (first = primary, rest = fallbacks). */
  providers: () => Promise<ProviderConfig[]> | ProviderConfig[];
  pool?: KeyPool;
  sink?: EventSink;
  limits?: Partial<RouterLimits>;
  sleep?: (ms: number) => Promise<void>;
  rand?: () => number;
  now?: () => number;
};

/**
 * Multi-provider router. Implements the same AIProvider interface the app
 * already uses, so every existing AI feature gets failover without changes.
 * Requests are tried sequentially — never sent to several providers in parallel.
 */
export class AIRouter implements AIProvider {
  readonly name = "router";
  readonly pool: KeyPool;
  private limits: RouterLimits;
  private sleep: (ms: number) => Promise<void>;
  private rand: () => number;
  private now: () => number;

  constructor(private deps: RouterDeps) {
    this.pool = deps.pool ?? new KeyPool();
    this.limits = { ...DEFAULT_LIMITS, ...deps.limits };
    this.sleep = deps.sleep ?? ((ms) => defaultSleep(ms));
    this.rand = deps.rand ?? Math.random;
    this.now = deps.now ?? Date.now;
  }

  isConfigured() {
    const p = this.deps.providers();
    if (p instanceof Promise) return true; // resolved lazily; real check happens per request
    return p.some((c) => c.keys.length > 0);
  }

  complete(opts: CompleteOptions) {
    return this.run("complete", opts, (a, ctx) => a.complete(ctx, opts));
  }

  async stream(opts: CompleteOptions, onText: (d: string) => void) {
    let emitted = false;
    return this.run(
      "stream",
      opts,
      async (a, ctx) => {
        const forward = (d: string) => {
          if (opts.signal?.aborted) throw new AIError("failed", "stopped by the user");
          if (d) emitted = true;
          onText(d);
        };
        if (a.capabilities.stream) return a.stream(ctx, opts, forward);
        // Provider without streaming: deliver the full answer in one piece.
        const r = await a.complete(ctx, opts);
        forward(r.text);
        return r;
      },
      // Once text reached the user, switching providers would splice two different answers.
      () => emitted,
    );
  }

  structured<T>(opts: StructuredOpts<T>) {
    return this.run("structured", opts, (a, ctx) => a.structured(ctx, opts), undefined, (a) => a.capabilities.structured);
  }

  async research(opts: ResearchOpts): Promise<ResearchResult & { usage: Usage }> {
    const r = await this.run("research", opts, (a, ctx) => a.research!(ctx, opts), undefined, (a) => a.capabilities.webSearch && !!a.research);
    return { searchAvailable: true, ...(r as typeof r & { searchAvailable?: boolean }) };
  }

  private async run<R>(
    op: Op,
    opts: CompleteOptions,
    call: (a: ProviderAdapter, ctx: CallContext) => Promise<R>,
    mustNotSwitch?: () => boolean,
    supports: (a: ProviderAdapter) => boolean = () => true,
  ): Promise<R> {
    const all = await this.deps.providers();
    const media = requiredMedia(opts);
    const candidates = all.filter(
      (p) => p.keys.length > 0 && supports(p.adapter) && (!media.images || p.adapter.capabilities.images) && (!media.pdf || p.adapter.capabilities.pdf) && (!media.youtube || p.adapter.capabilities.youtube),
    );
    if (!candidates.length) throw new AIError(all.some((p) => p.keys.length) ? "no_provider" : "not_configured");

    // Providers whose keys failed on the last try go after the ones that are working
    // (stable: otherwise the admin's order is kept), so one struggling provider doesn't slow every request.
    // Only connection trouble (timeouts, stalls, 5xx) in the last 2 minutes counts; limits and bad keys have their own handling.
    const struggling = (p: (typeof candidates)[number]) => p.keys.every((k, i) => this.pool.struggling(this.pool.peek(p.adapter.id, k, i)));
    candidates.sort((a, b) => Number(struggling(a)) - Number(struggling(b)));

    const tier = classifyTier(op, opts);
    const started = this.now();
    let attempts = 0;
    let last: ProviderError | null = null;
    let skippedForLimits = false;
    let skippedForAuth = false;

    type Next = "retry" | "nextModel" | "nextKey" | "nextProvider";
    providers: for (const p of candidates) {
      const models = p.adapter.models[tier].length ? p.adapter.models[tier] : p.adapter.models.medium;
      keys: for (let ki = 0; ki < p.keys.length; ki++) {
        const key = p.keys[ki];
        const st = this.pool.state(p.adapter.id, key, ki);
        if (!this.pool.usable(st)) {
          skippedForLimits ||= this.pool.status(st) === "cooling";
          skippedForAuth ||= this.pool.status(st) === "auth_failed";
          continue;
        }
        if (p.dailyLimitPerKey > 0 && this.deps.sink?.countLast24h) {
          const used = await this.deps.sink.countLast24h(p.adapter.id, st.id);
          if (used >= p.dailyLimitPerKey) {
            // Respect the configured quota: stop using this key until the window frees up.
            this.pool.coolDown(st, this.limits.quotaCooldownMs, "daily limit reached");
            skippedForLimits = true;
            continue;
          }
        }
        const queue = [...new Set([...(learnedModels.get(`${p.adapter.id}:${tier}`) ?? []), ...models])];
        let discovered = false;
        for (let mi = 0; mi < queue.length; mi++) {
          const model = queue[mi];
          for (let retry = 0; ; retry++) {
            if (attempts >= this.limits.maxAttempts || this.now() - started > this.limits.deadlineMs) break providers;
            attempts++;
            const t0 = this.now();
            let next: Next;
            try {
              const r = await call(p.adapter, { apiKey: key, model });
              const latencyMs = this.now() - t0;
              this.pool.success(st, latencyMs);
              if (!models.includes(model)) learnedModels.set(`${p.adapter.id}:${tier}`, [model]);
              await this.emit({ op, provider: p.adapter.id, keyId: st.id, model, tier, ok: true, latencyMs, attempt: attempts, usage: (r as { usage?: Usage }).usage });
              return r;
            } catch (e) {
              // Stopping an answer says nothing about the key, so it isn't marked as failing.
              if (opts.signal?.aborted) throw new AIError("failed", "stopped by the user");
              const err = toProviderError(e);
              last = err;
              this.pool.failure(st, `${err.kind}: ${err.message}`);
              await this.emit({ op, provider: p.adapter.id, keyId: st.id, model, tier, ok: false, kind: err.kind, status: err.status, latencyMs: this.now() - t0, attempt: attempts, message: err.message.slice(0, 300) });
              if (mustNotSwitch?.()) {
                // This answer can't continue elsewhere, but the next request should already skip a key that ran out.
                if (["quota", "rate_limit", "auth"].includes(err.kind)) await this.decide(err, st, retry);
                throw new AIError("failed", `stream interrupted after output started (${err.kind})`);
              }
              next = await this.decide(err, st, retry);
            }
            if (next === "retry") continue;
            if (next === "nextModel") {
              // Every configured model is gone (providers retire models): ask the provider what this key can use now.
              if (mi === queue.length - 1 && !discovered && p.adapter.listModels) {
                discovered = true;
                try {
                  const live = await p.adapter.listModels(key);
                  queue.push(...pickModels(p.adapter.id, live, tier, queue));
                } catch (e) {
                  last = toProviderError(e);
                }
              }
              break;
            }
            if (next === "nextKey") continue keys;
            continue providers;
          }
        }
      }
    }

    if (!last) throw new AIError(skippedForLimits ? "rate_limited" : skippedForAuth ? "auth" : "no_provider");
    throw new AIError(TO_APP_CODE[last.kind], `all providers failed after ${attempts} attempts; last: ${last.kind} ${last.message}`);
  }

  /** Maps a failure to the next step and updates key health. Never loops: every branch moves forward or stops. */
  private async decide(err: ProviderError, st: ReturnType<KeyPool["state"]>, retry: number): Promise<"retry" | "nextModel" | "nextKey" | "nextProvider"> {
    switch (err.kind) {
      case "refused":
      case "bad_request":
        // Not a capacity problem: sending the same request elsewhere won't help.
        throw new AIError(TO_APP_CODE[err.kind], err.message);
      case "auth":
        this.pool.markAuthFailed(st);
        return "nextKey";
      case "rate_limit":
        this.pool.coolDown(st, err.retryAfterMs ?? this.limits.rateLimitCooldownMs, "rate limited (429)");
        return "nextKey";
      case "quota":
        this.pool.coolDown(st, err.retryAfterMs ?? this.limits.quotaCooldownMs, "quota exhausted");
        return "nextKey";
      case "model_unavailable":
        return "nextModel";
      case "too_large":
      case "invalid_response":
        return "nextProvider";
      case "transient":
        if (retry < this.limits.maxTransientRetries) {
          await this.sleep(Math.min(this.limits.maxInlineWaitMs, err.retryAfterMs ?? backoffDelay(retry, 400, 8000, this.rand)));
          return "retry";
        }
        this.pool.coolDown(st, this.limits.transientCooldownMs, "repeated transient errors");
        return "nextKey";
    }
  }

  private async emit(e: Parameters<EventSink["record"]>[0]) {
    try {
      await this.deps.sink?.record(e);
    } catch {
      /* logging must never break a request */
    }
  }
}
