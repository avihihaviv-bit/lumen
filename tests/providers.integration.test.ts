/**
 * Integration test: the real adapters + router talk HTTP to a local server that
 * mimics the Gemini, Groq and OpenRouter APIs (status codes, Retry-After, SSE).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { z } from "zod";
import { AIRouter } from "@/server/ai/router/router";
import { KeyPool } from "@/server/ai/router/keys";
import { buildProviders } from "@/server/ai/router/config";
import type { RouterEvent } from "@/server/ai/router/types";

type Reply = { status: number; body?: unknown; headers?: Record<string, string>; sse?: string[] };
type Seen = { path: string; auth?: string; gkey?: string; body: Record<string, unknown> };

const queues: Record<string, Reply[]> = {};
const seen: Seen[] = [];
let server: http.Server;
let base = "";

function route(path: string) {
  if (path.startsWith("/groq/")) return "groq";
  if (path.startsWith("/or/")) return "openrouter";
  if (path.includes(":streamGenerateContent")) return "gemini-stream";
  return "gemini";
}

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const path = req.url ?? "";
      seen.push({ path, auth: req.headers.authorization, gkey: req.headers["x-goog-api-key"] as string | undefined, body: raw ? JSON.parse(raw) : {} });
      const r = queues[route(path)]?.shift() ?? { status: 500, body: { error: "no scripted reply" } };
      if (r.sse) {
        res.writeHead(r.status, { "Content-Type": "text/event-stream", ...r.headers });
        for (const d of r.sse) res.write(`data: ${d}\n\n`);
        return res.end();
      }
      res.writeHead(r.status, { "Content-Type": "application/json", ...r.headers });
      res.end(JSON.stringify(r.body ?? {}));
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((ok) => server.close(() => ok())));

let events: RouterEvent[];
beforeEach(() => {
  for (const k of Object.keys(queues)) delete queues[k];
  seen.length = 0;
  events = [];
});

function router(order: string[], env: Record<string, string>) {
  const providers = buildProviders({
    order,
    env: {
      GEMINI_BASE_URL: `${base}/gemini`,
      GROQ_BASE_URL: `${base}/groq`,
      OPENROUTER_BASE_URL: `${base}/or`,
      ...env,
    } as unknown as NodeJS.ProcessEnv,
  });
  return new AIRouter({ providers: () => providers, pool: new KeyPool(), sink: { record: (e) => void events.push(e) }, sleep: async () => {}, rand: () => 0 });
}

const opts = { system: "You are helpful.", messages: [{ role: "user" as const, content: "שלום" }] };
const oaiStream = (parts: string[]) => [...parts.map((p) => JSON.stringify({ choices: [{ delta: { content: p } }] })), JSON.stringify({ choices: [], usage: { prompt_tokens: 5, completion_tokens: 3 } }), "[DONE]"];

describe("real HTTP failover across providers", () => {
  it("Groq 429 → OpenRouter 503 → retry → streamed answer", async () => {
    queues.groq = [{ status: 429, headers: { "retry-after": "12" }, body: { error: { message: "Rate limit reached for model on requests per minute (RPM)" } } }];
    queues.openrouter = [{ status: 503, body: { error: { message: "upstream overloaded" } } }, { status: 200, sse: oaiStream(["של", "ום!"]) }];
    const r = router(["groq", "openrouter"], { GROQ_API_KEYS: "gk1", OPENROUTER_API_KEY: "ork" });
    const chunks: string[] = [];
    const out = await r.stream(opts, (d) => chunks.push(d));
    expect(out.text).toBe("שלום!");
    expect(chunks).toEqual(["של", "ום!"]);
    expect(out.usage).toEqual({ inputTokens: 5, outputTokens: 3 });
    expect(events.map((e) => `${e.provider}:${e.ok ? "ok" : e.kind}:${e.status ?? ""}`)).toEqual(["groq:rate_limit:429", "openrouter:transient:503", "openrouter:ok:"]);
    // Retry-After honored for the cool-down
    const groqKey = r.pool.all().find((s) => s.provider === "groq")!;
    expect(groqKey.cooldownUntil - Date.now()).toBeGreaterThan(10_000);
    // Keys travel only in the Authorization header
    expect(seen[0].auth).toBe("Bearer gk1");
    expect(seen.every((s) => !s.path.includes("gk1") && !s.path.includes("ork"))).toBe(true);
    // Sequential: the same request body went to one provider at a time, in order
    expect(seen.map((s) => route(s.path))).toEqual(["groq", "openrouter", "openrouter"]);
  });

  it("Gemini: invalid key (400 API_KEY_INVALID) is disabled, the second key answers", async () => {
    queues.gemini = [
      { status: 400, body: { error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT", details: [{ reason: "API_KEY_INVALID" }] } } },
      { status: 200, body: { candidates: [{ content: { parts: [{ text: "תשובה מג׳מיני" }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 4 } } },
    ];
    const r = router(["gemini"], { GEMINI_API_KEYS: "bad,good" });
    const out = await r.complete(opts);
    expect(out.text).toBe("תשובה מג׳מיני");
    expect(seen.map((s) => s.gkey)).toEqual(["bad", "good"]);
    expect(seen.every((s) => !s.path.includes("good") && !s.path.includes("bad"))).toBe(true); // key not in URL
    expect(events[0].kind).toBe("auth");
    const bad = r.pool.all().find((s) => s.index === 0)!;
    expect(r.pool.status(bad)).toBe("auth_failed");
    // Request body uses Gemini's format
    expect(seen[1].body.systemInstruction).toEqual({ parts: [{ text: "You are helpful." }] });
  });

  it("Gemini daily quota (429 PerDay + RetryInfo) → Groq, with model fallback on Groq 404", async () => {
    queues.gemini = [
      {
        status: 429,
        body: { error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "Quota exceeded for metric generate_requests_per_model_per_day, limit: PerDay", details: [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "3600s" }] } },
      },
    ];
    queues.groq = [
      { status: 404, body: { error: { message: "The model `llama-3.3-70b-versatile` does not exist", code: "model_not_found" } } },
      { status: 200, body: { choices: [{ message: { content: "fallback model answer" }, finish_reason: "stop" }], usage: { prompt_tokens: 3, completion_tokens: 3 } } },
    ];
    const r = router(["gemini", "groq"], { GEMINI_API_KEY: "g", GROQ_API_KEY: "q", GROQ_MODELS_MEDIUM: "llama-3.3-70b-versatile,llama-3.1-8b-instant" });
    const out = await r.complete(opts);
    expect(out.text).toBe("fallback model answer");
    expect(events.map((e) => e.kind ?? "ok")).toEqual(["quota", "model_unavailable", "ok"]);
    expect((seen[2].body as { model: string }).model).toBe("llama-3.1-8b-instant");
    const gem = r.pool.all().find((s) => s.provider === "gemini")!;
    expect(gem.cooldownUntil - Date.now()).toBeGreaterThan(3_500_000);
  });

  it("Gemini SSE streaming is parsed", async () => {
    queues["gemini-stream"] = [
      {
        status: 200,
        sse: [
          JSON.stringify({ candidates: [{ content: { parts: [{ text: "Hello " }] } }] }),
          JSON.stringify({ candidates: [{ content: { parts: [{ text: "world" }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 2, candidatesTokenCount: 2 } }),
        ],
      },
    ];
    const r = router(["gemini"], { GEMINI_API_KEY: "g" });
    const chunks: string[] = [];
    const out = await r.stream(opts, (d) => chunks.push(d));
    expect(chunks).toEqual(["Hello ", "world"]);
    expect(out.text).toBe("Hello world");
    expect(seen[0].path).toContain(":streamGenerateContent?alt=sse");
  });

  it("structured output: invalid JSON from Groq → valid JSON from OpenRouter (fenced) is schema-validated", async () => {
    queues.groq = [{ status: 200, body: { choices: [{ message: { content: "sorry, here you go: {not json" } }] } }];
    queues.openrouter = [{ status: 200, body: { choices: [{ message: { content: '```json\n{"cards":[{"front":"a","back":"b"}]}\n```' } }] } }];
    const r = router(["groq", "openrouter"], { GROQ_API_KEY: "q", OPENROUTER_API_KEY: "o" });
    const out = await r.structured({ ...opts, schema: z.object({ cards: z.array(z.object({ front: z.string(), back: z.string() })) }), schemaName: "cards" });
    expect(out.data.cards[0]).toEqual({ front: "a", back: "b" });
    expect((seen[0].body as { response_format?: unknown }).response_format).toEqual({ type: "json_object" }); // Groq JSON mode
    expect((seen[1].body as { response_format?: unknown }).response_format).toBeUndefined(); // OpenRouter: prompt-only
  });

  it("Gemini research returns sources only from grounding metadata", async () => {
    queues.gemini = [
      {
        status: 200,
        body: {
          candidates: [
            {
              content: { parts: [{ text: "Quadratic equations have the form ax²+bx+c=0." }] },
              groundingMetadata: {
                webSearchQueries: ["quadratic equation"],
                groundingChunks: [{ web: { uri: "https://example.edu/quadratics", title: "example.edu" } }],
                groundingSupports: [{ segment: { text: "ax²+bx+c=0" }, groundingChunkIndices: [0] }],
              },
            },
          ],
        },
      },
    ];
    const r = router(["groq", "gemini"], { GROQ_API_KEY: "q", GEMINI_API_KEY: "g" });
    const out = await r.research({ ...opts, maxSearches: 3 });
    expect(out.sources).toEqual([{ url: "https://example.edu/quadratics", title: "example.edu", citedText: "ax²+bx+c=0" }]);
    expect(out.searches).toBe(1);
    expect((seen[0].body as { tools: unknown }).tools).toEqual([{ google_search: {} }]);
    expect(seen.every((s) => route(s.path) === "gemini")).toBe(true); // Groq has no web search → skipped
  });

  it("all providers down → one clear error, bounded number of calls", async () => {
    queues.groq = Array(10).fill({ status: 503, body: {} });
    queues.openrouter = Array(10).fill({ status: 502, body: {} });
    queues.gemini = Array(10).fill({ status: 500, body: {} });
    const r = router(["gemini", "groq", "openrouter"], { GEMINI_API_KEY: "g", GROQ_API_KEY: "q", OPENROUTER_API_KEY: "o" });
    await expect(r.complete(opts)).rejects.toMatchObject({ code: "unavailable" });
    expect(seen.length).toBeLessThanOrEqual(8);
  });
});
