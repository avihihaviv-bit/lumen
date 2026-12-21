import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const g = globalThis as unknown as { __demoSecret?: string };

/**
 * Encryption key for secrets stored in the database.
 * APP_ENCRYPTION_KEY is preferred. Without it, a key is derived from DATABASE_URL
 * (which is not stored in the database, so a database leak alone doesn't reveal keys).
 * In demo mode (no database) the key must be the same on every server instance, so keys kept in
 * encrypted cookies can be read anywhere: it is derived from the deployment's project id (set
 * APP_ENCRYPTION_KEY for a secret of your own). Locally, a random per-process key is used.
 */
function masterKey() {
  const secret =
    process.env.APP_ENCRYPTION_KEY ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    (process.env.VERCEL_PROJECT_ID ? `vercel:${process.env.VERCEL_PROJECT_ID}` : null) ||
    (g.__demoSecret ??= randomBytes(32).toString("hex"));
  return createHash("sha256").update(`lumen-secrets:${secret}`).digest();
}

export function encryptSecret(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", masterKey(), iv);
  const ciphertext = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return { ciphertext: ciphertext.toString("base64"), iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64") };
}

export function decryptSecret(s: { ciphertext: string; iv: string; tag: string }): string | null {
  try {
    const d = createDecipheriv("aes-256-gcm", masterKey(), Buffer.from(s.iv, "base64"));
    d.setAuthTag(Buffer.from(s.tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(s.ciphertext, "base64")), d.final()]).toString("utf8");
  } catch {
    return null; // wrong master key (e.g. it was rotated) — treat as missing
  }
}
