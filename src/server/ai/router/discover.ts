import type { Tier } from "./types";

/** Not chat models, or not general-purpose ones. */
const NOT_CHAT = /embed|tts|whisper|audio|speech|image|vision-preview|guard|moderation|transcri|live|native|realtime|aqa|imagen|veo|robotics|computer-use|learnlm|safeguard|prompt-guard|orpheus|compound/i;

function version(id: string) {
  const m = id.match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : 0;
}

/**
 * Picks replacement models from a provider's live model list when the configured ones
 * no longer exist. Prefers stable, general chat models that fit the tier. Never picks a paid-only
 * model on OpenRouter when free ones are listed for a key that may have no credits.
 */
export function pickModels(provider: string, ids: string[], tier: Tier, exclude: string[], n = 2): string[] {
  const pool = ids.filter((id) => !NOT_CHAT.test(id) && !exclude.includes(id));
  const score = (id: string) => {
    const s = id.toLowerCase();
    let v = 0;
    if (/preview|exp|experimental|beta/.test(s)) v -= 30;
    if (provider === "gemini") {
      if (!s.startsWith("gemini")) return -999;
      if (s.includes("flash")) v += tier === "large" ? 10 : 40;
      if (s.includes("lite")) v += tier === "small" ? 15 : -10;
      if (s.includes("pro")) v += tier === "large" ? 40 : 0;
      if (s.includes("latest")) v += 5;
      v += version(s.replace(/^gemini-/, "")) * 10;
    } else if (provider === "groq") {
      if (/llama|gpt-oss|qwen|kimi|mixtral|gemma|deepseek|mistral/.test(s)) v += 20;
      if (/70b|120b|versatile/.test(s)) v += tier === "small" ? 0 : 20;
      if (/8b|instant|20b/.test(s)) v += tier === "small" ? 20 : 0;
    } else if (provider === "openrouter") {
      if (s.endsWith(":free")) v += 30;
      if (/gemini|llama|gpt|qwen|deepseek|mistral/.test(s)) v += 15;
      if (/70b|120b|flash|mini/.test(s)) v += 5;
    }
    return v;
  };
  return pool
    .map((id) => ({ id, v: score(id) }))
    .filter((x) => x.v > -999)
    .sort((a, b) => b.v - a.v)
    .slice(0, n)
    .map((x) => x.id);
}
