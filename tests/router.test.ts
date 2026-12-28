import { describe, it, expect, beforeEach } from "vitest";
import { z } from "zod";
import { AIRouter } from "@/server/ai/router/router";
import { KeyPool } from "@/server/ai/router/keys";
import { ProviderError, type FailureKind, type ProviderAdapter, type ProviderConfig, type RouterEvent } from "@/server/ai/router/types";
import { buildProviders } from "@/server/ai/router/config";
import { AIError } from "@/server/ai/errors";
import { classifyHttp, classifyInBody, parseRetryAfter } from "@/server/ai/router/http";
import { backoffDelay } from "@/server/ai/router/backoff";
import { classifyTier } from "@/server/ai/router/complexity";

type Step = FailureKind | "ok" | { stream: string[]; failAfter?: FailureKind };
type Call = { provider: string; key: string; model: string };

/** Fake provider: each call consumes the next scripted outcome. */
function fake(id: string, script: Step[], calls: Call[], caps: Partial<ProviderAdapter["capabilities"]> = {}): ProviderAdapter {
  let i = 0;
  const next = (key: string, model: string) => {
    calls.push({ provider: id, key, model });
    return script[Math.min(i++, script.length - 1)];
  };
  const fail = (k: FailureKind) => {
    throw new ProviderError(k, `${id} ${k}`, k === "rate_limit" ? 429 : k === "auth" ? 401 : k === "transient" ? 503 : undefined);
  };
  return {
    id,
    label: id,
    capabilities: { stream: true, structured: true, images: true, pdf: true, webSearch: false, ...caps },
    models: { small: ["s1"], medium: ["m1", "m2"], large: ["l1"] },
    async complete(ctx) {
      const s = next(ctx.apiKey, ctx.model);
      if (s === "ok") return { text: `${id}:${ctx.model}`, usage: { inputTokens: 1, outputTokens: 1 } };
      if (typeof s === "string") fail(s);
      throw new Error("unexpected");
    },
    async stream(ctx, _o, onText) {
      const s = next(ctx.apiKey, ctx.model);
      if (s === "ok") {
        onText(`${id}`);
        return { text: id, usage: { inputTokens: 1, outputTokens: 1 } };
      }
      if (typeof s === "string") fail(s);
      const st = s as { stream: string[]; failAfter?: FailureKind };
      for (const d of st.stream) onText(d);
      if (st.failAfter) fail(st.failAfter);
      return { text: st.stream.join(""), usage: { inputTokens: 1, outputTokens: 1 } };
    },
    async structured(ctx, opts) {
      const s = next(ctx.apiKey, ctx.model);
      if (s === "ok") return { data: opts.schema.parse({ v: id }), usage: { inputTokens: 1, outputTokens: 1 } };
      if (typeof s === "string") fail(s);
      throw new Error("unexpected");
    },
  };
}

const cfg = (adapter: ProviderAdapter, keys = ["k1"], dailyLimitPerKey = 0): ProviderConfig => ({ adapter, keys, dailyLimitPerKey });
const opts = { system: "s", messages: [{ role: "user" as const, content: "hi" }] };

let calls: Call[];
let events: RouterEvent[];
let sleeps: number[];
let now: number;

function mk(providers: ProviderConfig[], extra: Partial<ConstructorParameters<typeof AIRouter>[0]> = {}) {
  return new AIRouter({
    providers: () => providers,
    pool: new KeyPool(() => now),
    sink: { record: (e) => void events.push(e) },
    sleep: async (ms) => void sleeps.push(ms),
    rand: () => 0.5,
    now: () => now,
    ...extra,
  });
}

beforeEach(() => {
  calls = [];
  events = [];
  sleeps = [];
  now = 1_000_000;
});

describe("failover", () => {
  it("429 on the primary provider fails over to the next provider", async () => {
    const r = mk([cfg(fake("gemini", ["rate_limit"], calls)), cfg(fake("groq", ["ok"], calls))]);
    const out = await r.complete(opts);
    expect(out.text).toBe("groq:m1");
    expect(calls.map((c) => c.provider)).toEqual(["gemini", "groq"]);
    expect(events.map((e) => [e.provider, e.ok, e.kind])).toEqual([
      ["gemini", false, "rate_limit"],
      ["groq", true, undefined],
    ]);
  });

  it("a rate-limited key is cooled down and skipped on the next request, then reused after the cool-down", async () => {
    const gem = fake("gemini", ["rate_limit", "ok"], calls);
    const r = mk([cfg(gem), cfg(fake("groq", ["ok", "ok"], calls))]);
    await r.complete(opts);
    calls.length = 0;
    await r.complete(opts);
    expect(calls.map((c) => c.provider)).toEqual(["groq"]); // gemini still cooling
    now += 31_000; // default 30s cool-down passed
    calls.length = 0;
    expect((await r.complete(opts)).text).toBe("gemini:m1");
  });

  it("uses the provider's Retry-After for the cool-down", async () => {
    const gem = fake("gemini", ["ok"], calls);
    gem.complete = async () => {
      throw new ProviderError("rate_limit", "429", 429, 120_000);
    };
    const r = mk([cfg(gem), cfg(fake("groq", ["ok", "ok"], calls))]);
    await r.complete(opts);
    const st = r.pool.all().find((s) => s.provider === "gemini")!;
    expect(st.cooldownUntil - now).toBe(120_000);
  });

  it("503 is retried with exponential backoff + jitter, then fails over", async () => {
    const r = mk([cfg(fake("gemini", ["transient", "transient", "transient"], calls)), cfg(fake("groq", ["ok"], calls))]);
    const out = await r.complete(opts);
    expect(out.text).toBe("groq:m1");
    expect(calls.filter((c) => c.provider === "gemini")).toHaveLength(3); // 1 + 2 retries
    expect(sleeps).toEqual([200, 400]); // rand=0.5 → half of 400, 800
  });

  it("recovers on the same provider when a transient error clears", async () => {
    const r = mk([cfg(fake("gemini", ["transient", "ok"], calls)), cfg(fake("groq", ["ok"], calls))]);
    expect((await r.complete(opts)).text).toBe("gemini:m1");
    expect(calls.every((c) => c.provider === "gemini")).toBe(true);
  });

  it("auth error disables only that key and tries the provider's next key", async () => {
    const gem = fake("gemini", ["auth", "ok", "ok"], calls);
    const r = mk([cfg(gem, ["bad-key", "good-key"]), cfg(fake("groq", ["ok"], calls))]);
    expect((await r.complete(opts)).text).toBe("gemini:m1");
    expect(calls.map((c) => c.key)).toEqual(["bad-key", "good-key"]);
    const bad = r.pool.all().find((s) => s.index === 0)!;
    expect(r.pool.status(bad)).toBe("auth_failed");
    now += 10 * 60 * 60_000; // auth failures don't expire on their own
    calls.length = 0;
    await r.complete(opts);
    expect(calls.map((c) => c.key)).toEqual(["good-key"]);
  });

  it("distinguishes auth from rate limit: quota gets a long cool-down, auth is disabled", async () => {
    const r = mk([cfg(fake("gemini", ["quota"], calls), ["a"]), cfg(fake("groq", ["auth"], calls), ["b"]), cfg(fake("or", ["ok"], calls))]);
    await r.complete(opts);
    const [g, q] = r.pool.all();
    expect(r.pool.status(g)).toBe("cooling");
    expect(g.cooldownUntil - now).toBe(60 * 60_000);
    expect(r.pool.status(q)).toBe("auth_failed");
  });

  it("model unavailable falls through to the next model of the same provider", async () => {
    const r = mk([cfg(fake("gemini", ["model_unavailable", "ok"], calls))]);
    expect((await r.complete(opts)).text).toBe("gemini:m2");
    expect(calls.map((c) => c.model)).toEqual(["m1", "m2"]);
  });

  it("safety refusals and bad requests are NOT sent to other providers", async () => {
    for (const k of ["refused", "bad_request"] as const) {
      calls = [];
      const r = mk([cfg(fake("gemini", [k], calls)), cfg(fake("groq", ["ok"], calls))]);
      await expect(r.complete(opts)).rejects.toBeInstanceOf(AIError);
      expect(calls.map((c) => c.provider)).toEqual(["gemini"]);
    }
  });

  it("invalid structured output fails over to another provider", async () => {
    const r = mk([cfg(fake("gemini", ["invalid_response"], calls)), cfg(fake("groq", ["ok"], calls))]);
    const out = await r.structured({ ...opts, schema: z.object({ v: z.string() }), schemaName: "t" });
    expect(out.data.v).toBe("groq");
  });
});

describe("loop protection", () => {
  it("never exceeds maxAttempts even when everything keeps failing", async () => {
    const providers = ["a", "b", "c", "d"].map((p) => cfg(fake(p, ["transient"], calls), ["k1", "k2", "k3"]));
    const r = mk(providers, { limits: { maxAttempts: 5 } });
    await expect(r.complete(opts)).rejects.toMatchObject({ code: "unavailable" });
    expect(calls.length).toBe(5);
  });

  it("stops at the deadline", async () => {
    const providers = ["a", "b"].map((p) => cfg(fake(p, ["transient"], calls)));
    const r = mk(providers, { limits: { deadlineMs: 1000 }, sleep: async () => void (now += 2000) });
    await expect(r.complete(opts)).rejects.toBeInstanceOf(AIError);
    expect(calls.length).toBe(1); // the backoff after the first failure crosses the deadline → no further calls
  });

  it("each key/model is tried at most 1 + maxTransientRetries times per request", async () => {
    const r = mk([cfg(fake("a", ["transient"], calls))], { limits: { maxAttempts: 50 } });
    await expect(r.complete(opts)).rejects.toBeInstanceOf(AIError);
    expect(calls.length).toBe(3);
  });

  it("reports rate_limited when every key is cooling and nothing was attempted", async () => {
    const r = mk([cfg(fake("a", ["rate_limit"], calls))]);
    await expect(r.complete(opts)).rejects.toMatchObject({ code: "rate_limited" });
    calls.length = 0;
    await expect(r.complete(opts)).rejects.toMatchObject({ code: "rate_limited" });
    expect(calls.length).toBe(0);
  });
});

describe("streaming", () => {
  it("fails over when the stream breaks before any text was sent", async () => {
    const out: string[] = [];
    const r = mk([cfg(fake("a", [{ stream: [], failAfter: "transient" }, { stream: [], failAfter: "transient" }, { stream: [], failAfter: "transient" }], calls)), cfg(fake("b", ["ok"], calls))]);
    const res = await r.stream(opts, (d) => out.push(d));
    expect(res.text).toBe("b");
    expect(out).toEqual(["b"]);
  });

  it("does NOT switch provider after text reached the user (no spliced answers)", async () => {
    const out: string[] = [];
    const r = mk([cfg(fake("a", [{ stream: ["Hello "], failAfter: "transient" }], calls)), cfg(fake("b", ["ok"], calls))]);
    await expect(r.stream(opts, (d) => out.push(d))).rejects.toBeInstanceOf(AIError);
    expect(out).toEqual(["Hello "]);
    expect(calls.map((c) => c.provider)).toEqual(["a"]);
  });

  it("falls back to a single chunk for providers without streaming", async () => {
    const out: string[] = [];
    const r = mk([cfg(fake("a", ["ok"], calls, { stream: false }))]);
    await r.stream(opts, (d) => out.push(d));
    expect(out).toEqual(["a:m1"]);
  });
});

describe("selection", () => {
  it("skips providers that can't handle attachments", async () => {
    const pdfOpts = { system: "s", messages: [{ role: "user" as const, content: [{ type: "pdf" as const, data: "x" }, { type: "text" as const, text: "sum" }] }] };
    const r = mk([cfg(fake("groq", ["ok"], calls, { pdf: false })), cfg(fake("gemini", ["ok"], calls))]);
    expect((await r.complete(pdfOpts)).text).toBe("gemini:m1"); // files stay on the fast tier
    expect(calls.map((c) => c.provider)).toEqual(["gemini"]);
  });

  it("research only goes to providers with web search", async () => {
    const r = mk([cfg(fake("groq", ["ok"], calls))]);
    await expect(r.research({ ...opts, maxSearches: 3 })).rejects.toMatchObject({ code: "no_provider" });
  });

  it("stops using a key at its configured daily limit", async () => {
    const r = mk([cfg(fake("a", ["ok"], calls), ["k1"], 100), cfg(fake("b", ["ok"], calls))], {
      sink: { record: () => {}, countLast24h: async () => 100 },
    });
    expect((await r.complete(opts)).text).toBe("b:m1");
    expect(calls.map((c) => c.provider)).toEqual(["b"]);
  });

  it("picks the model tier from request complexity", () => {
    expect(classifyTier("complete", { ...opts, effort: "low" })).toBe("small");
    expect(classifyTier("complete", opts)).toBe("medium");
    expect(classifyTier("structured", { ...opts, effort: "high" })).toBe("large");
    expect(classifyTier("research", opts)).toBe("large");
    expect(classifyTier("complete", { system: "x".repeat(30_000), messages: [] })).toBe("medium");
  });

  it("never runs the same request on two providers at once", async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const slow = (id: string, outcome: FailureKind | "ok"): ProviderAdapter => {
      const f = fake(id, [outcome], calls);
      const orig = f.complete;
      f.complete = async (ctx, o) => {
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 5));
        try {
          return await orig(ctx, o);
        } finally {
          inFlight--;
        }
      };
      return f;
    };
    const r = mk([cfg(slow("a", "rate_limit")), cfg(slow("b", "rate_limit")), cfg(slow("c", "ok"))]);
    await r.complete(opts);
    expect(maxInFlight).toBe(1);
  });
});

describe("error classification", () => {
  it("separates auth, rate limit, quota, model and transient errors", () => {
    expect(classifyHttp(401, "unauthorized").kind).toBe("auth");
    expect(classifyHttp(400, '{"error":{"status":"INVALID_ARGUMENT","details":[{"reason":"API_KEY_INVALID"}]}}').kind).toBe("auth");
    expect(classifyHttp(429, "Rate limit reached for model in organization on requests per minute").kind).toBe("rate_limit");
    expect(classifyHttp(429, "Quota exceeded for metric: generate_content_free_tier_requests, limit: PerDay").kind).toBe("quota");
    expect(classifyHttp(429, "Rate limit reached ... on tokens per day (TPD)").kind).toBe("quota");
    expect(classifyHttp(402, "Insufficient credits").kind).toBe("quota");
    expect(classifyHttp(404, "models/gemini-9 is not found").kind).toBe("model_unavailable");
    expect(classifyHttp(400, "The model `llama-2` has been decommissioned").kind).toBe("model_unavailable");
    expect(classifyHttp(503, "The model is overloaded").kind).toBe("transient");
    expect(classifyHttp(500, "internal").kind).toBe("transient");
    expect(classifyHttp(400, "This model's maximum context length is 8192 tokens").kind).toBe("too_large");
    expect(classifyHttp(400, "messages: field required").kind).toBe("bad_request");
  });

  it("parses Retry-After in seconds and as a date", () => {
    expect(parseRetryAfter("7")).toBe(7000);
    expect(parseRetryAfter(new Date(Date.now() + 5000).toUTCString())).toBeGreaterThan(3000);
    expect(parseRetryAfter(null)).toBeUndefined();
  });

  it("backoff grows exponentially, is capped and jittered", () => {
    expect(backoffDelay(0, 400, 8000, () => 1)).toBe(400);
    expect(backoffDelay(3, 400, 8000, () => 1)).toBe(3200);
    expect(backoffDelay(10, 400, 8000, () => 1)).toBe(8000);
    expect(backoffDelay(3, 400, 8000, () => 0)).toBe(0);
  });
});

describe("retired models", () => {
  it("asks the provider for its live models when every configured model is gone, then remembers the one that works", async () => {
    const calls: Call[] = [];
    const a = fake("gemini-test", ["model_unavailable", "ok", "ok"], calls);
    a.models = { small: ["old-model"], medium: ["old-model"], large: ["old-model"] };
    let listed = 0;
    a.listModels = async () => {
      listed++;
      return ["text-embedding-9", "new-chat-model"];
    };
    const r = new AIRouter({ providers: () => [cfg(a)], pool: new KeyPool(), sleep: async () => {} });
    expect((await r.complete(opts)).text).toBe("gemini-test:new-chat-model");
    expect(calls.map((c) => c.model)).toEqual(["old-model", "new-chat-model"]);
    expect(listed).toBe(1);
    await r.complete(opts);
    expect(calls.at(-1)!.model).toBe("new-chat-model"); // tried first now, no second listing
    expect(listed).toBe(1);
  });

  it("picks current Gemini chat models and skips non-chat ones", async () => {
    const { pickModels } = await import("@/server/ai/router/discover");
    const live = ["embedding-001", "gemini-2.0-flash", "gemini-3.0-flash", "gemini-3.0-pro", "gemini-3.0-flash-preview-tts", "imagen-4"];
    expect(pickModels("gemini", live, "medium", [])[0]).toBe("gemini-3.0-flash");
    expect(pickModels("gemini", live, "large", [])[0]).toBe("gemini-3.0-pro");
  });
});

describe("YouTube input", () => {
  it("is sent to Gemini as file_data and never routed to a provider that can't watch video", async () => {
    const { geminiAdapter } = await import("@/server/ai/router/gemini");
    let sent: unknown = null;
    const fetchImpl = (async (_u: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "# notes" }] }, finishReason: "STOP" }] }), { status: 200 });
    }) as typeof fetch;
    const g = geminiAdapter({ models: { small: ["g"], medium: ["g"], large: ["g"] }, fetchImpl });
    const calls: Call[] = [];
    const groq = fake("groq", ["ok"], calls, { youtube: false });
    const r = new AIRouter({ providers: () => [cfg(groq), cfg(g)], pool: new KeyPool(), sleep: async () => {} });
    const out = await r.complete({ system: "s", messages: [{ role: "user", content: [{ type: "youtube", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }, { type: "text", text: "sum" }] }] });
    expect(out.text).toBe("# notes");
    expect(calls).toHaveLength(0);
    expect(JSON.stringify(sent)).toContain('"file_data":{"file_uri":"https://www.youtube.com/watch?v=dQw4w9WgXcQ"}');
  });
});

describe("speed", () => {
  it("keeps files and long texts on the fast tier; only research and hard tasks use the large one", async () => {
    const { classifyTier } = await import("@/server/ai/router/complexity");
    const pdf = { system: "s", messages: [{ role: "user" as const, content: [{ type: "pdf" as const, data: "x" }, { type: "text" as const, text: "sum" }] }] };
    expect(classifyTier("complete", pdf)).toBe("medium");
    expect(classifyTier("complete", { system: "s", messages: [{ role: "user", content: "x".repeat(50_000) }] })).toBe("medium");
    expect(classifyTier("structured", { ...pdf, effort: "high" })).toBe("large");
    expect(classifyTier("research", pdf)).toBe("large");
  });
  it("limits Gemini thinking by effort", async () => {
    const { thinkingConfig } = await import("@/server/ai/router/gemini");
    expect(thinkingConfig("gemini-2.5-flash", "low")).toEqual({ thinkingBudget: 0 });
    expect(thinkingConfig("gemini-2.5-flash", undefined)).toEqual({ thinkingBudget: 1024 });
    expect(thinkingConfig("gemini-3.0-flash", "medium")).toEqual({ thinkingLevel: "low" });
    expect(thinkingConfig("gemini-2.5-flash-lite", "low")).toEqual({ thinkingBudget: 0 });
    expect(thinkingConfig("gemma-3", "low")).toBeNull();
  });
  it("retries a Gemini request without the thinking setting if the model rejects it", async () => {
    const { geminiAdapter } = await import("@/server/ai/router/gemini");
    const bodies: string[] = [];
    const fetchImpl = (async (_u: string, init: RequestInit) => {
      bodies.push(String(init.body));
      if (String(init.body).includes("thinkingConfig")) return new Response(JSON.stringify({ error: { message: "thinking_budget is not supported" } }), { status: 400 });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] }, finishReason: "STOP" }] }), { status: 200 });
    }) as typeof fetch;
    const g = geminiAdapter({ models: { small: ["g"], medium: ["g"], large: ["g"] }, fetchImpl });
    const r = await g.complete({ apiKey: "k", model: "gemini-2.5-flash" }, { system: "s", messages: [{ role: "user", content: "hi" }] });
    expect(r.text).toBe("ok");
    expect(bodies).toHaveLength(2);
  });
});

describe("speed", () => {
  it("a provider whose last request timed out goes after a working one (for 2 minutes)", async () => {
    const gem = fake("gemini", ["transient", "transient", "transient", "ok", "ok"], calls);
    const r = mk([cfg(gem), cfg(fake("groq", ["ok", "ok", "ok"], calls))]);
    expect((await r.complete(opts)).text).toBe("groq:m1"); // gemini failed 3 times, groq answered
    calls.length = 0;
    expect((await r.complete(opts)).text).toBe("groq:m1"); // gemini skipped while it is struggling
    expect(calls.map((c) => c.provider)).toEqual(["groq"]);
    now += 16_000 + 121_000; // cool-down and the 2-minute window passed
    calls.length = 0;
    expect((await r.complete(opts)).text).toBe("gemini:m1");
  });
});

describe("stalled streams", () => {
  it("a stream that goes silent fails as transient (so the router can switch providers)", async () => {
    const { sseData } = await import("@/server/ai/router/http");
    const enc = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({ start: (c) => c.enqueue(enc.encode("data: one\n\n")) }); // then silence
    const got: string[] = [];
    const run = (async () => {
      for await (const d of sseData(new Response(body), { firstMs: 50, nextMs: 50 })) got.push(d);
    })();
    await expect(run).rejects.toMatchObject({ kind: "transient" });
    expect(got).toEqual(["one"]);
  });
});

describe("a key that ran out", () => {
  it("is recognised in every provider's wording, not only 429", () => {
    expect(classifyHttp(400, "Your credit balance is too low to access the API").kind).toBe("quota");
    expect(classifyHttp(403, "Key limit exceeded (total limit)").kind).toBe("quota");
    expect(classifyHttp(400, "Organization has reached its spend limit").kind).toBe("quota");
    expect(classifyHttp(403, "Forbidden").kind).toBe("auth");
    expect(classifyHttp(400, "max_tokens must be less than the limit").kind).toBe("bad_request");
    expect(classifyInBody({ code: 402, message: "Insufficient credits" }).kind).toBe("quota");
    expect(classifyInBody({ code: "rate_limit_exceeded", message: "Rate limit reached" }).kind).toBe("rate_limit");
    expect(classifyInBody({ status: "RESOURCE_EXHAUSTED", message: "x" }).kind).toBe("rate_limit");
    expect(classifyInBody({ code: 400, message: "upstream hiccup" }).kind).toBe("transient");
  });

  const reply = (status: number, body: unknown) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  const good = { choices: [{ message: { content: "ok" }, finish_reason: "stop" }] };
  for (const [name, first] of [
    ["400 credit balance", () => reply(400, { error: { message: "Your credit balance is too low" } })],
    ["403 key limit", () => reply(403, { error: { message: "Key limit exceeded" } })],
    ["error inside a 200", () => reply(200, { error: { code: 402, message: "Insufficient credits" } })],
    ["429 daily", () => reply(429, { error: { message: "Limit reached on requests per day (RPD)" } })],
  ] as const)
    it(`${name}: moves to the next provider at once, and skips the empty key next time`, async () => {
      const hosts: string[] = [];
      const fetchImpl = (async (u: string) => {
        const h = new URL(u).host;
        hosts.push(h);
        return h.includes("groq") ? first() : reply(200, good);
      }) as unknown as typeof fetch;
      const env = { GROQ_API_KEY: "g", OPENROUTER_API_KEY: "o", AI_PROVIDER_ORDER: "groq,openrouter" } as unknown as NodeJS.ProcessEnv;
      const r = mk(buildProviders({ env, fetchImpl }));
      expect((await r.complete(opts)).text).toBe("ok");
      expect(hosts).toEqual(["api.groq.com", "openrouter.ai"]);
      await r.complete(opts);
      expect(hosts).toEqual(["api.groq.com", "openrouter.ai", "openrouter.ai"]);
      expect(sleeps).toEqual([]);
    });

  it("running out in the middle of an answer: the next request goes straight to the other provider", async () => {
    const r = mk([cfg(fake("a", [{ stream: ["Hel"], failAfter: "quota" }], calls)), cfg(fake("b", ["ok"], calls))]);
    await expect(r.stream(opts, () => {})).rejects.toBeInstanceOf(AIError);
    calls.length = 0;
    expect((await r.stream(opts, () => {})).text).toBe("b");
    expect(calls.map((c) => c.provider)).toEqual(["b"]);
  });
});
