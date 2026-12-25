import { createHash } from "node:crypto";

/** Stable, non-reversible id for a key (safe to log and show). Never expose the key itself. */
export function keyId(provider: string, key: string, index: number) {
  return `${provider}#${index + 1}:${createHash("sha256").update(key).digest("hex").slice(0, 6)}`;
}

export type KeyStatus = "healthy" | "cooling" | "auth_failed";

export type KeyState = {
  id: string;
  provider: string;
  index: number;
  cooldownUntil: number;
  cooldownReason?: string;
  authFailed: boolean;
  successes: number;
  failures: number;
  consecutiveFailures: number;
  lastError?: string;
  lastUsedAt?: number;
  lastLatencyMs?: number;
};

/**
 * Per-process health state for each key. Shared across requests in the same
 * server instance; each serverless instance keeps its own copy (the DB event
 * log gives the global picture).
 */
export class KeyPool {
  private states = new Map<string, KeyState>();

  constructor(private now: () => number = Date.now) {}

  state(provider: string, key: string, index: number): KeyState {
    const id = keyId(provider, key, index);
    let s = this.states.get(id);
    if (!s) {
      s = { id, provider, index, cooldownUntil: 0, authFailed: false, successes: 0, failures: 0, consecutiveFailures: 0 };
      this.states.set(id, s);
    }
    return s;
  }

  /** The state if this key was used before (does not create one). */
  peek(provider: string, key: string, index: number): KeyState | undefined {
    return this.states.get(keyId(provider, key, index));
  }

  /** True when the key's last request failed on the connection (timeout, stall, 5xx) within the window. */
  struggling(s: KeyState | undefined, windowMs = 120_000) {
    return !!s && s.consecutiveFailures > 0 && (s.lastError ?? "").startsWith("transient") && this.now() - (s.lastUsedAt ?? 0) < windowMs;
  }

  status(s: KeyState): KeyStatus {
    if (s.authFailed) return "auth_failed";
    if (s.cooldownUntil > this.now()) return "cooling";
    return "healthy";
  }

  usable(s: KeyState) {
    return this.status(s) === "healthy";
  }

  success(s: KeyState, latencyMs: number) {
    s.successes++;
    s.consecutiveFailures = 0;
    s.lastUsedAt = this.now();
    s.lastLatencyMs = latencyMs;
  }

  failure(s: KeyState, message: string) {
    s.failures++;
    s.consecutiveFailures++;
    s.lastError = message.slice(0, 200);
    s.lastUsedAt = this.now();
  }

  coolDown(s: KeyState, ms: number, reason: string) {
    s.cooldownUntil = Math.max(s.cooldownUntil, this.now() + ms);
    s.cooldownReason = reason;
  }

  markAuthFailed(s: KeyState) {
    s.authFailed = true;
  }

  reset(id?: string) {
    for (const s of this.states.values()) {
      if (id && s.id !== id) continue;
      s.cooldownUntil = 0;
      s.cooldownReason = undefined;
      s.authFailed = false;
      s.consecutiveFailures = 0;
    }
  }

  all() {
    return [...this.states.values()];
  }
}
