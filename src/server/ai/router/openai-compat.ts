import type { AIMessage, CompleteOptions, Usage } from "../types";
import { request, sseData, type FetchLike } from "./http";
import { parseStructured, schemaInstruction } from "./structured";
import { ProviderError, type Capabilities, type CallContext, type ProviderAdapter, type StructuredOpts, type Tier } from "./types";

type OAIMessage = { role: "system" | "user" | "assistant"; content: string | Record<string, unknown>[] };

function toMessages(system: string, messages: AIMessage[], pdf: boolean): OAIMessage[] {
  const out: OAIMessage[] = [{ role: "system", content: system }];
  for (const m of messages) {
    if (typeof m.content === "string") {
      out.push({ role: m.role, content: m.content });
      continue;
    }
    out.push({
      role: m.role,
      content: m.content.map((p) => {
        if (p.type === "text") return { type: "text", text: p.text };
        if (p.type === "image") return { type: "image_url", image_url: { url: `data:${p.mediaType};base64,${p.data}` } };
        if (p.type === "youtube") throw new ProviderError("bad_request", "provider cannot watch YouTube videos");
        if (!pdf) throw new ProviderError("bad_request", "provider does not accept PDF input");
        return { type: "file", file: { filename: p.title ?? "document.pdf", file_data: `data:application/pdf;base64,${p.data}` } };
      }),
    });
  }
  return out;
}

const usageOf = (u: { prompt_tokens?: number; completion_tokens?: number } | undefined): Usage => ({ inputTokens: u?.prompt_tokens ?? 0, outputTokens: u?.completion_tokens ?? 0 });

type Choice = { message?: { content?: string | null }; delta?: { content?: string | null }; finish_reason?: string | null };

function checkFinish(c: Choice | undefined) {
  if (c?.finish_reason === "content_filter") throw new ProviderError("refused", "content filtered by provider");
}

/** Adapter for OpenAI-compatible chat-completions APIs (Groq, OpenRouter, and similar). */
export function openAICompatAdapter(cfg: {
  id: string;
  label: string;
  baseUrl: string;
  models: Record<Tier, string[]>;
  capabilities: Capabilities;
  extraHeaders?: Record<string, string>;
  /** Some APIs support response_format json_object; others reject it, so it's opt-in. */
  jsonMode: boolean;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
}): ProviderAdapter {
  const f = cfg.fetchImpl ?? fetch;
  const timeout = cfg.timeoutMs ?? 120_000;
  const headers = (key: string) => ({ "Content-Type": "application/json", Authorization: `Bearer ${key}`, ...cfg.extraHeaders });
  const body = (ctx: CallContext, opts: CompleteOptions, extra: Record<string, unknown> = {}, system = opts.system) => ({
    model: ctx.model,
    messages: toMessages(system, opts.messages, cfg.capabilities.pdf),
    max_tokens: opts.maxTokens ?? 8192,
    ...extra,
  });

  async function complete(ctx: CallContext, opts: CompleteOptions, extra?: Record<string, unknown>, system?: string) {
    const res = await request(f, `${cfg.baseUrl}/chat/completions`, { method: "POST", headers: headers(ctx.apiKey), body: JSON.stringify(body(ctx, opts, extra, system)) }, timeout);
    const j = (await res.json()) as { choices?: Choice[]; usage?: Parameters<typeof usageOf>[0]; error?: { message?: string; code?: number } };
    if (j.error) throw new ProviderError("transient", `provider error: ${j.error.message ?? ""}`.slice(0, 240), j.error.code);
    const c = j.choices?.[0];
    checkFinish(c);
    const text = c?.message?.content ?? "";
    if (!text.trim()) throw new ProviderError("invalid_response", "empty response");
    return { text, usage: usageOf(j.usage) };
  }

  return {
    id: cfg.id,
    label: cfg.label,
    capabilities: cfg.capabilities,
    models: cfg.models,
    async listModels(apiKey) {
      const res = await request(f, `${cfg.baseUrl}/models`, { headers: headers(apiKey) }, 20_000);
      const j = (await res.json()) as { data?: { id: string; active?: boolean }[] };
      return (j.data ?? []).filter((m) => m.active !== false).map((m) => m.id);
    },
    complete: (ctx, opts) => complete(ctx, opts),
    async stream(ctx, opts, onText) {
      const res = await request(
        f,
        `${cfg.baseUrl}/chat/completions`,
        { method: "POST", headers: headers(ctx.apiKey), body: JSON.stringify(body(ctx, opts, { stream: true, stream_options: { include_usage: true } })) },
        timeout,
        { stream: true },
      );
      let text = "";
      let usage: Usage = { inputTokens: 0, outputTokens: 0 };
      for await (const data of sseData(res)) {
        if (data === "[DONE]") break;
        let j: { choices?: Choice[]; usage?: Parameters<typeof usageOf>[0]; x_groq?: { usage?: Parameters<typeof usageOf>[0] }; error?: { message?: string } };
        try {
          j = JSON.parse(data);
        } catch {
          continue; // keep-alive comments etc.
        }
        if (j.error) throw new ProviderError("transient", `stream error: ${j.error.message ?? ""}`.slice(0, 240));
        const c = j.choices?.[0];
        checkFinish(c);
        const d = c?.delta?.content;
        if (d) {
          text += d;
          onText(d);
        }
        const u = j.usage ?? j.x_groq?.usage;
        if (u) usage = usageOf(u);
      }
      if (!text.trim()) throw new ProviderError("invalid_response", "empty stream");
      return { text, usage };
    },
    async structured<T>(ctx: CallContext, opts: StructuredOpts<T>) {
      const system = opts.system + schemaInstruction(opts.schema, opts.schemaName);
      const r = await complete(ctx, opts, cfg.jsonMode ? { response_format: { type: "json_object" } } : {}, system);
      return { data: parseStructured(opts.schema, r.text, opts.schemaName), usage: r.usage };
    },
  };
}
