import { ProviderError, type FailureKind } from "./types";

/** Parses Retry-After (seconds or HTTP date) into ms. */
export function parseRetryAfter(v: string | null | undefined, now = Date.now()): number | undefined {
  if (!v) return undefined;
  const s = Number(v);
  if (Number.isFinite(s)) return Math.max(0, s * 1000);
  const t = Date.parse(v);
  return Number.isFinite(t) ? Math.max(0, t - now) : undefined;
}

/** "38s" / "1.5s" (Google RetryInfo) → ms */
export function parseDuration(v: unknown): number | undefined {
  if (typeof v !== "string") return undefined;
  const m = v.match(/^(\d+(?:\.\d+)?)s$/);
  return m ? Math.round(Number(m[1]) * 1000) : undefined;
}

/** The key or account has used up what it may use, in any wording. Providers send this with different status codes, 400 and 403 included. */
const USED_UP =
  /credit balance|insufficient[ _](funds|credits?|quota|balance)|out of credits|(spend|spending|usage|billing|hard|monthly|key)[ _](hard[ _])?limit[^.]{0,30}(reached|exceeded|hit)|(reached|exceeded)[^.]{0,30}(spend|spending|usage|billing|monthly|key)[ _](hard[ _])?limit|quota[ _](exceeded|exhausted)|exceeded your current quota/;
export const isUsedUp = (message: string) => USED_UP.test(message.toLowerCase());

/**
 * Classifies an HTTP failure. Body text is used only for classification and
 * short log messages; it never contains user content (providers echo errors, not prompts).
 */
export function classifyHttp(status: number, body: string, retryAfterMs?: number): ProviderError {
  const b = body.toLowerCase();
  const msg = `${status} ${body.slice(0, 240)}`;
  const k = (kind: FailureKind) => new ProviderError(kind, msg, status, retryAfterMs);

  // Used up, but not sent as 429: move on to the next key instead of treating it as a bad key or a bad request.
  if (status >= 400 && status < 500 && status !== 429 && USED_UP.test(b)) return k("quota");
  // Google returns 400 for a bad key.
  if (status === 401 || status === 403 || b.includes("api_key_invalid") || b.includes("api key not valid") || b.includes("invalid api key") || b.includes("invalid_api_key"))
    return k(status === 403 && (b.includes("quota") || b.includes("billing")) ? "quota" : "auth");
  if (status === 402) return k("quota"); // e.g. OpenRouter: insufficient credits
  if (status === 429) {
    const daily = /per[ _-]?day|perday|daily|tokens per day|requests per day|\btpd\b|\brpd\b|exceeded your current quota|billing|insufficient|credits/.test(b);
    return k(daily ? "quota" : "rate_limit");
  }
  if (status === 404 || /model[^.]{0,40}(not found|does not exist|decommissioned|not supported|is not available|no longer)/.test(b) || b.includes("model_not_found") || b.includes("model_decommissioned") || b.includes("no endpoints found"))
    return k("model_unavailable");
  if (status === 413 || /context[ _]length|maximum context|too many tokens|request too large|token limit|input is too long/.test(b)) return k("too_large");
  if (b.includes("json_validate_failed") || b.includes("response_format")) return k("invalid_response");
  if ([408, 409, 425, 500, 502, 503, 504, 520, 522, 524, 529].includes(status) || b.includes("overloaded") || b.includes("unavailable")) return k("transient");
  if (status >= 500) return k("transient");
  return k("bad_request");
}

/** An error sent inside a successful (200) response or in the middle of a stream. Limits and bad keys keep their meaning; anything else is transient. */
export function classifyInBody(e: { message?: string; code?: number | string; status?: string }): ProviderError {
  const n = Number(e.code);
  const text = `${e.message ?? ""} ${e.status ?? ""} ${typeof e.code === "string" ? e.code : ""}`.trim();
  const limit = /rate[ _]limit|resource_exhausted|too many requests/i.test(text);
  const err = classifyHttp(n >= 400 && n < 600 ? n : isUsedUp(text) ? 402 : limit ? 429 : 503, text);
  return ["quota", "rate_limit", "auth", "model_unavailable"].includes(err.kind) ? err : new ProviderError("transient", `provider error: ${text}`.slice(0, 240), n || undefined);
}

export type FetchLike = typeof fetch;

/** How long a streamed answer may wait for its response headers, and then for each next piece. */
export const STREAM_HEADERS_MS = 30_000;
export const STREAM_FIRST_DATA_MS = 45_000;
export const STREAM_IDLE_MS = 30_000;

/**
 * fetch with a timeout; network/timeout failures become transient ProviderErrors.
 * For streams the timeout covers only the wait for headers (a long answer keeps streaming);
 * a stalled stream is caught by sseData's idle timer, so the router can move to another provider quickly.
 */
export async function request(fetchImpl: FetchLike, url: string, init: RequestInit, timeoutMs: number, opts: { stream?: boolean } = {}): Promise<Response> {
  let res: Response;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error(`no response in ${Math.round((opts.stream ? Math.min(timeoutMs, STREAM_HEADERS_MS) : timeoutMs) / 1000)}s`)), opts.stream ? Math.min(timeoutMs, STREAM_HEADERS_MS) : timeoutMs);
  try {
    res = await fetchImpl(url, { ...init, signal: ac.signal });
    if (opts.stream) clearTimeout(timer);
    else {
      // Non-streamed: keep the timer for the body too, and clear it once the body is read.
      const read = res.text.bind(res);
      res.text = () => read().finally(() => clearTimeout(timer));
      const json = res.json.bind(res);
      res.json = () => json().finally(() => clearTimeout(timer));
    }
  } catch (e) {
    clearTimeout(timer);
    throw new ProviderError("transient", `network: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    let retry = parseRetryAfter(res.headers.get("retry-after"));
    if (retry === undefined) {
      try {
        const details = JSON.parse(text)?.error?.details;
        if (Array.isArray(details)) for (const d of details) retry ??= parseDuration(d?.retryDelay);
      } catch {}
    }
    throw classifyHttp(res.status, text, retry);
  }
  return res;
}

/** Reads a server-sent-events body and yields each `data:` payload. A stream that goes silent too long fails as transient. */
export async function* sseData(res: Response, idle = { firstMs: STREAM_FIRST_DATA_MS, nextMs: STREAM_IDLE_MS }): AsyncGenerator<string> {
  if (!res.body) return;
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let first = true;
  try {
    while (true) {
      let chunk;
      let t: ReturnType<typeof setTimeout> | undefined;
      try {
        const wait = first ? idle.firstMs : idle.nextMs;
        chunk = await Promise.race([
          reader.read(),
          new Promise<never>((_, rej) => {
            t = setTimeout(() => rej(new ProviderError("transient", `stream stalled: nothing for ${Math.round(wait / 1000)}s`)), wait);
          }),
        ]);
        first = false;
      } catch (e) {
        if (e instanceof ProviderError) {
          await reader.cancel().catch(() => {});
          throw e;
        }
        throw new ProviderError("transient", `stream read failed: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        clearTimeout(t);
      }
      if (chunk.done) break;
      buf += dec.decode(chunk.value, { stream: true });
      let i;
      while ((i = buf.search(/\r?\n\r?\n/)) !== -1) {
        const event = buf.slice(0, i);
        buf = buf.slice(i).replace(/^\r?\n\r?\n/, "");
        const data = event
          .split(/\r?\n/)
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trimStart())
          .join("\n");
        if (data) yield data;
      }
    }
    const tail = buf.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n");
    if (tail) yield tail;
  } finally {
    reader.releaseLock();
  }
}

/** Extracts a JSON value from model text (tolerates ```json fences and surrounding prose). */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = (fenced ? fenced[1] : text).trim();
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.search(/[[{]/);
    const end = Math.max(candidate.lastIndexOf("}"), candidate.lastIndexOf("]"));
    if (start >= 0 && end > start) return JSON.parse(candidate.slice(start, end + 1));
    throw new ProviderError("invalid_response", "response is not JSON");
  }
}
