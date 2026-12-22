import type { CompleteOptions } from "../types";
import type { Op, Tier } from "./types";

function textLength(opts: CompleteOptions) {
  let n = opts.system.length;
  for (const m of opts.messages) n += typeof m.content === "string" ? m.content.length : m.content.reduce((a, p) => a + (p.type === "text" ? p.text.length : 4000), 0);
  return n;
}

/**
 * Chooses a model tier from the request itself (no content is sent anywhere to decide):
 * research and high-effort requests → large; low-effort short requests → small; everything else → medium.
 */
export function classifyTier(op: Op, opts: CompleteOptions): Tier {
  const len = textLength(opts);
  // Files, images and long texts go to the fast tier too: today's fast models read them well and
  // the large tier is several times slower. Only research and explicitly hard tasks use it.
  if (op === "research" || opts.effort === "high") return "large";
  if (opts.effort === "low" && len < 4_000 && op !== "structured") return "small";
  return "medium";
}

/** Needed capabilities for a request (images / PDFs only go to providers that accept them). */
export function requiredMedia(opts: CompleteOptions) {
  let images = false;
  let pdf = false;
  let youtube = false;
  for (const m of opts.messages)
    if (typeof m.content !== "string")
      for (const p of m.content) {
        if (p.type === "image") images = true;
        if (p.type === "pdf") pdf = true;
        if (p.type === "youtube") youtube = true;
      }
  return { images, pdf, youtube };
}
