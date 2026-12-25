import type { AIMessage, CompleteOptions, ResearchSource, Usage } from "../types";
import { request, sseData, type FetchLike } from "./http";
import { parseStructured, schemaInstruction } from "./structured";
import { ProviderError, type CallContext, type ProviderAdapter, type ResearchOpts, type StructuredOpts, type Tier } from "./types";

const DEFAULT_BASE = "https://generativelanguage.googleapis.com/v1beta";

type Part = { text?: string; thought?: boolean };
type Candidate = {
  content?: { parts?: Part[] };
  finishReason?: string;
  groundingMetadata?: {
    webSearchQueries?: string[];
    groundingChunks?: { web?: { uri?: string; title?: string } }[];
    groundingSupports?: { segment?: { text?: string }; groundingChunkIndices?: number[] }[];
  };
};
type GResponse = { candidates?: Candidate[]; promptFeedback?: { blockReason?: string }; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number } };

function contents(messages: AIMessage[]) {
  return messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts:
      typeof m.content === "string"
        ? [{ text: m.content }]
        : m.content.map((p) =>
            p.type === "text"
              ? { text: p.text }
              : p.type === "youtube"
                ? { file_data: { file_uri: p.url } }
                : { inline_data: { mime_type: p.type === "pdf" ? "application/pdf" : p.mediaType, data: p.data } },
          ),
  }));
}

const BLOCKED = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"]);

function textOf(r: GResponse) {
  if (r.promptFeedback?.blockReason) throw new ProviderError("refused", `blocked: ${r.promptFeedback.blockReason}`);
  const c = r.candidates?.[0];
  if (c?.finishReason && BLOCKED.has(c.finishReason)) throw new ProviderError("refused", `blocked: ${c.finishReason}`);
  return (c?.content?.parts ?? []).filter((p) => !p.thought && p.text).map((p) => p.text).join("");
}

const usageOf = (r: GResponse): Usage => ({ inputTokens: r.usageMetadata?.promptTokenCount ?? 0, outputTokens: r.usageMetadata?.candidatesTokenCount ?? 0 });

/**
 * How long the model may think before answering. Thinking is what makes Gemini slow: everyday study
 * tasks get a small budget, only high-effort work (research, hard questions) thinks freely.
 */
export function thinkingConfig(model: string, effort?: CompleteOptions["effort"], streaming = false): Record<string, unknown> | null {
  const m = model.toLowerCase();
  if (/gemini-2\.5-flash/.test(m)) return { thinkingBudget: effort === "high" ? -1 : effort === "low" ? 0 : streaming ? 256 : 1024 };
  if (/gemini-2\.5-pro/.test(m)) return { thinkingBudget: effort === "high" ? -1 : 1024 };
  if (/gemini-[3-9]/.test(m)) return { thinkingLevel: effort === "high" ? "high" : "low" };
  return null;
}

export function geminiAdapter(cfg: { models: Record<Tier, string[]>; baseUrl?: string; fetchImpl?: FetchLike; timeoutMs?: number }): ProviderAdapter {
  const BASE = cfg.baseUrl ?? DEFAULT_BASE;
  const f = cfg.fetchImpl ?? fetch;
  const timeout = cfg.timeoutMs ?? 120_000;
  // The key goes in a header, not the URL, so it never lands in URL logs.
  const headers = (key: string) => ({ "Content-Type": "application/json", "x-goog-api-key": key });
  const body = (opts: CompleteOptions, extra: Record<string, unknown> = {}, gen: Record<string, unknown> = {}) => ({
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: contents(opts.messages),
    generationConfig: { maxOutputTokens: opts.maxTokens ?? 16384, ...gen },
    ...extra,
  });
  const url = (model: string, method: string) => `${BASE}/models/${encodeURIComponent(model)}:${method}`;

  async function generate(ctx: CallContext, b: Record<string, unknown>, effort?: CompleteOptions["effort"]) {
    const thinking = thinkingConfig(ctx.model, effort);
    const withThinking = thinking ? { ...b, generationConfig: { ...(b.generationConfig as object), thinkingConfig: thinking } } : b;
    let res: Response;
    try {
      res = await request(f, url(ctx.model, "generateContent"), { method: "POST", headers: headers(ctx.apiKey), body: JSON.stringify(withThinking) }, timeout);
    } catch (e) {
      // A model that doesn't accept this thinking setting: send the plain request instead of failing.
      if (!thinking || !(e instanceof ProviderError) || e.kind !== "bad_request" || !/thinking/i.test(e.message)) throw e;
      res = await request(f, url(ctx.model, "generateContent"), { method: "POST", headers: headers(ctx.apiKey), body: JSON.stringify(b) }, timeout);
    }
    return (await res.json()) as GResponse;
  }

  return {
    id: "gemini",
    label: "Google Gemini",
    capabilities: { stream: true, structured: true, images: true, pdf: true, webSearch: true, youtube: true },
    models: cfg.models,
    async listModels(apiKey) {
      const res = await request(f, `${BASE}/models?pageSize=1000`, { headers: headers(apiKey) }, 20_000);
      const j = (await res.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
      return (j.models ?? []).filter((m) => m.supportedGenerationMethods?.includes("generateContent")).map((m) => m.name.replace(/^models\//, ""));
    },
    async complete(ctx, opts) {
      const r = await generate(ctx, body(opts), opts.effort);
      const text = textOf(r);
      if (!text.trim()) throw new ProviderError("invalid_response", "empty response");
      return { text, usage: usageOf(r) };
    },
    async stream(ctx, opts, onText) {
      // Chat answers: a small thinking budget so the first words arrive fast (high effort still thinks freely).
      const think = thinkingConfig(ctx.model, opts.effort, true);
      const res = await request(f, `${url(ctx.model, "streamGenerateContent")}?alt=sse`, { method: "POST", headers: headers(ctx.apiKey), body: JSON.stringify(think && /gemini-(2\.5-flash|[3-9])/i.test(ctx.model) ? body(opts, {}, { thinkingConfig: think }) : body(opts)) }, timeout, { stream: true });
      let text = "";
      let usage: Usage = { inputTokens: 0, outputTokens: 0 };
      for await (const data of sseData(res)) {
        let j: GResponse & { error?: { message?: string } };
        try {
          j = JSON.parse(data);
        } catch {
          continue;
        }
        if (j.error) throw new ProviderError("transient", `stream error: ${j.error.message ?? ""}`.slice(0, 240));
        const d = textOf(j);
        if (d) {
          text += d;
          onText(d);
        }
        if (j.usageMetadata) usage = usageOf(j);
      }
      if (!text.trim()) throw new ProviderError("invalid_response", "empty stream");
      return { text, usage };
    },
    async structured<T>(ctx: CallContext, opts: StructuredOpts<T>) {
      const r = await generate(ctx, body({ ...opts, system: opts.system + schemaInstruction(opts.schema, opts.schemaName) }, {}, { responseMimeType: "application/json" }), opts.effort);
      return { data: parseStructured(opts.schema, textOf(r), opts.schemaName), usage: usageOf(r) };
    },
    async research(ctx: CallContext, opts: ResearchOpts) {
      // Grounding with Google Search: sources come from groundingMetadata, never from model prose.
      const searchEnabled = process.env.AI_WEB_SEARCH !== "false";
      const r = await generate(ctx, body(opts, searchEnabled ? { tools: [{ google_search: {} }] } : {}));
      const text = textOf(r);
      if (!text.trim()) throw new ProviderError("invalid_response", "empty research response");
      const g = r.candidates?.[0]?.groundingMetadata;
      const chunks = g?.groundingChunks ?? [];
      const sources: ResearchSource[] = [];
      chunks.forEach((c, i) => {
        if (!c.web?.uri) return;
        const cited = (g?.groundingSupports ?? [])
          .filter((s) => s.groundingChunkIndices?.includes(i) && s.segment?.text)
          .map((s) => s.segment!.text!)
          .join("\n")
          .slice(0, 2000);
        if (!sources.some((s) => s.url === c.web!.uri)) sources.push({ url: c.web.uri, title: c.web.title ?? c.web.uri, citedText: cited });
      });
      return { text, sources, searches: g?.webSearchQueries?.length ?? 0, searchAvailable: searchEnabled, usage: usageOf(r) };
    },
  };
}
