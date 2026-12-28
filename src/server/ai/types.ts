import type { z } from "zod";

/** Provider-neutral message format used by the rest of the app. */
export type AIContentPart =
  | { type: "text"; text: string }
  | { type: "image"; mediaType: "image/png" | "image/jpeg" | "image/gif" | "image/webp"; data: string }
  | { type: "pdf"; data: string; title?: string }
  /** A public YouTube video the model watches itself (Gemini only). */
  | { type: "youtube"; url: string };

export type AIMessage = { role: "user" | "assistant"; content: string | AIContentPart[] };

export type AIEffort = "low" | "medium" | "high";

export type CompleteOptions = {
  system: string;
  messages: AIMessage[];
  maxTokens?: number;
  effort?: AIEffort;
  /** The student pressed stop: the answer ends here, and it is nobody's failure. */
  signal?: AbortSignal;
};

export type Usage = { inputTokens: number; outputTokens: number };

export type ResearchSource = { url: string; title: string; citedText: string };
export type ResearchResult = { text: string; sources: ResearchSource[]; searches: number; searchAvailable: boolean };

export interface AIProvider {
  readonly name: string;
  isConfigured(): boolean;
  complete(opts: CompleteOptions): Promise<{ text: string; usage: Usage }>;
  /** Streams text deltas; resolves usage when done. */
  stream(opts: CompleteOptions, onText: (delta: string) => void): Promise<{ text: string; usage: Usage }>;
  /** JSON output constrained to a schema and validated with zod. */
  structured<T>(opts: CompleteOptions & { schema: z.ZodType<T>; schemaName: string }): Promise<{ data: T; usage: Usage }>;
  /** Web research with real sources (search tool). */
  research(opts: CompleteOptions & { maxSearches: number; allowFetch?: boolean }): Promise<ResearchResult & { usage: Usage }>;
}
