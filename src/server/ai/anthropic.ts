import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { AIError } from "./errors";
import type { AIMessage, CompleteOptions, ResearchSource, Usage } from "./types";
import { isUsedUp } from "./router/http";
import { ProviderError, type CallContext, type ProviderAdapter, type Tier } from "./router/types";

const FALLBACK_BETA = "server-side-fallback-2026-07-01";

// One SDK client per key. Retries are left to the router (maxRetries: 0) so backoff and failover happen in one place.
const clients = new Map<string, Anthropic>();
function client(apiKey: string) {
  let c = clients.get(apiKey);
  if (!c) {
    c = new Anthropic({ apiKey, timeout: 180_000, maxRetries: 0 });
    clients.set(apiKey, c);
  }
  return c;
}

function toParams(messages: AIMessage[]): Anthropic.Beta.Messages.BetaMessageParam[] {
  return messages.map((m) => {
    if (typeof m.content === "string") return { role: m.role, content: m.content };
    const content: Anthropic.Beta.Messages.BetaContentBlockParam[] = m.content.map((p) => {
      if (p.type === "text") return { type: "text", text: p.text };
      if (p.type === "image") return { type: "image", source: { type: "base64", media_type: p.mediaType, data: p.data } };
      if (p.type === "youtube") return { type: "text", text: `YouTube: ${p.url}` }; // never routed here (no youtube capability)
      return { type: "document", source: { type: "base64", media_type: "application/pdf", data: p.data }, title: p.title };
    });
    return { role: m.role, content };
  });
}

function retryAfterOf(e: InstanceType<typeof Anthropic.APIError>) {
  const v = e.headers?.get?.("retry-after");
  const n = v ? Number(v) : NaN;
  return Number.isFinite(n) ? n * 1000 : undefined;
}

/** Most-specific-first mapping of SDK errors to router failure kinds. */
function mapError(e: unknown): never {
  if (e instanceof ProviderError || e instanceof AIError) throw e;
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new ProviderError("auth", e.message, e.status);
  if (e instanceof Anthropic.RateLimitError) {
    const spendCap = /spend|billing|credit/i.test(e.message);
    throw new ProviderError(spendCap ? "quota" : "rate_limit", e.message, 429, retryAfterOf(e));
  }
  if (e instanceof Anthropic.NotFoundError) throw new ProviderError("model_unavailable", e.message, 404);
  if (e instanceof Anthropic.APIConnectionTimeoutError) throw new ProviderError("transient", e.message);
  if (e instanceof Anthropic.APIConnectionError) throw new ProviderError("transient", e.message);
  if (e instanceof Anthropic.InternalServerError) throw new ProviderError("transient", e.message, e.status, retryAfterOf(e));
  if (e instanceof Anthropic.APIError) {
    if (e.status === 413) throw new ProviderError("too_large", e.message, 413);
    if (e.status === 402 || isUsedUp(e.message)) throw new ProviderError("quota", e.message, e.status);
    if (e.status === 529) throw new ProviderError("transient", e.message, 529, retryAfterOf(e));
    if (e.status && e.status >= 500) throw new ProviderError("transient", e.message, e.status);
    throw new ProviderError("bad_request", e.message, e.status);
  }
  throw new ProviderError("transient", e instanceof Error ? e.message : String(e));
}

function usageOf(m: Anthropic.Beta.Messages.BetaMessage): Usage {
  return { inputTokens: m.usage.input_tokens ?? 0, outputTokens: m.usage.output_tokens ?? 0 };
}

function textOf(m: Anthropic.Beta.Messages.BetaMessage): string {
  if (m.stop_reason === "refusal") throw new ProviderError("refused", "model refused");
  return m.content
    .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
}

/** Server-side refusal fallbacks exist for these families only (not Haiku). */
const supportsFallbacks = (m: string) => /^claude-(opus|sonnet|fable|mythos)-/.test(m);

function base(ctx: CallContext, opts: CompleteOptions, maxTokens: number) {
  return {
    model: ctx.model,
    max_tokens: opts.maxTokens ?? maxTokens,
    system: opts.system,
    messages: toParams(opts.messages),
    output_config: { effort: opts.effort ?? "medium" },
    ...(supportsFallbacks(ctx.model) ? { betas: [FALLBACK_BETA], fallbacks: "default" as const } : {}),
  };
}

export const anthropicAdapter = (models: Record<Tier, string[]>): ProviderAdapter => ({
  id: "anthropic",
  label: "Anthropic Claude",
  capabilities: { stream: true, structured: true, images: true, pdf: true, webSearch: true },
  models,

  async complete(ctx, opts) {
    try {
      const msg = await client(ctx.apiKey).beta.messages.create(base(ctx, opts, 16000));
      const text = textOf(msg);
      if (!text.trim()) throw new ProviderError("invalid_response", "empty");
      return { text, usage: usageOf(msg) };
    } catch (e) {
      mapError(e);
    }
  },

  async stream(ctx, opts, onText) {
    try {
      const stream = client(ctx.apiKey).beta.messages.stream(base(ctx, opts, 32000));
      for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") onText(event.delta.text);
      }
      const msg = await stream.finalMessage();
      return { text: textOf(msg), usage: usageOf(msg) };
    } catch (e) {
      mapError(e);
    }
  },

  async structured(ctx, { schema, schemaName, ...opts }) {
    try {
      const jsonSchema = z.toJSONSchema(schema, { target: "draft-7" }) as Record<string, unknown>;
      delete jsonSchema.$schema;
      // Streamed so large outputs don't hit HTTP timeouts; we only need the final message.
      const msg = await client(ctx.apiKey)
        .beta.messages.stream({
          ...base(ctx, opts, 16000),
          output_config: {
            effort: opts.effort ?? "medium",
            format: { type: "json_schema", schema: jsonSchema },
          },
        })
        .finalMessage();
      const text = textOf(msg);
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        throw new ProviderError("invalid_response", `${schemaName}: not JSON`);
      }
      const parsed = schema.safeParse(json);
      if (!parsed.success) throw new ProviderError("invalid_response", `${schemaName}: ${parsed.error.message.slice(0, 200)}`);
      return { data: parsed.data, usage: usageOf(msg) };
    } catch (e) {
      mapError(e);
    }
  },

  async research(ctx, { maxSearches, allowFetch, ...opts }) {
    const searchEnabled = process.env.AI_WEB_SEARCH !== "false";
    try {
      const tools: Anthropic.Beta.Messages.BetaToolUnion[] = [];
      if (searchEnabled) tools.push({ type: "web_search_20260209", name: "web_search", max_uses: maxSearches });
      if (searchEnabled && allowFetch) tools.push({ type: "web_fetch_20260209", name: "web_fetch", max_uses: 4 });

      let messages = toParams(opts.messages);
      let final: Anthropic.Beta.Messages.BetaMessage | null = null;
      const usage: Usage = { inputTokens: 0, outputTokens: 0 };
      // Server tools may pause long turns (pause_turn); continue up to a few times.
      for (let i = 0; i < 4; i++) {
        const stream = client(ctx.apiKey).beta.messages.stream({
          ...base(ctx, { ...opts, messages: [] }, 32000),
          messages,
          tools,
        });
        const msg = await stream.finalMessage();
        usage.inputTokens += msg.usage.input_tokens ?? 0;
        usage.outputTokens += msg.usage.output_tokens ?? 0;
        final = msg;
        if (msg.stop_reason !== "pause_turn") break;
        messages = [...messages, { role: "assistant", content: msg.content as Anthropic.Beta.Messages.BetaContentBlockParam[] }];
      }
      if (!final) throw new ProviderError("invalid_response", "no message");
      if (final.stop_reason === "refusal") throw new ProviderError("refused", "model refused");

      // Sources come only from actual tool results and citations — never from model prose.
      const sources = new Map<string, ResearchSource>();
      let searches = 0;
      let text = "";
      for (const block of final.content) {
        if (block.type === "web_search_tool_result") {
          searches++;
          if (Array.isArray(block.content)) {
            for (const r of block.content) {
              if (r.type === "web_search_result" && !sources.has(r.url)) sources.set(r.url, { url: r.url, title: r.title, citedText: "" });
            }
          }
        } else if (block.type === "web_fetch_tool_result") {
          const c = block.content;
          if (c.type === "web_fetch_result" && !sources.has(c.url)) sources.set(c.url, { url: c.url, title: c.content?.title ?? c.url, citedText: "" });
        } else if (block.type === "text") {
          text += block.text;
          for (const cit of block.citations ?? []) {
            if (cit.type === "web_search_result_location") {
              const s = sources.get(cit.url) ?? { url: cit.url, title: cit.title ?? cit.url, citedText: "" };
              if (cit.cited_text && !s.citedText.includes(cit.cited_text)) s.citedText = (s.citedText + "\n" + cit.cited_text).trim();
              sources.set(cit.url, s);
            }
          }
        }
      }
      return { text, sources: [...sources.values()], searches, searchAvailable: searchEnabled, usage };
    } catch (e) {
      mapError(e);
    }
  },
});
