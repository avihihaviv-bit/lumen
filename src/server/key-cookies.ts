import "server-only";
import { cookies } from "next/headers";
import { decryptSecret, encryptSecret } from "./crypto";
import { isDemoDb } from "@/db";

/**
 * Without a database (demo mode) Vercel runs each page in a separate server with its own memory,
 * so a key saved in one would be missing in the next. In that mode the key is also kept in an
 * encrypted, httpOnly cookie: the browser stores it but page scripts can't read it, and only the
 * server can decrypt it.
 */
const name = (provider: string) => `lumen_k_${provider}`;
const MAX_AGE = 400 * 24 * 3600;

export const keysInCookies = () => isDemoDb();

export async function setKeyCookie(provider: string, key: string) {
  if (!keysInCookies()) return;
  const e = encryptSecret(key);
  (await cookies()).set(name(provider), `${e.iv}.${e.tag}.${e.ciphertext}.${key.slice(-4)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function deleteKeyCookie(provider: string) {
  if (!keysInCookies()) return;
  (await cookies()).delete(name(provider));
}

/** Keys kept in cookies: provider → { key, last4 }. Unreadable cookies are ignored. */
export async function keyCookies(providers: readonly string[]) {
  const out: Record<string, { key: string; last4: string }> = {};
  if (!keysInCookies()) return out;
  let jar;
  try {
    jar = await cookies();
  } catch {
    return out; // outside a request
  }
  for (const p of providers) {
    const v = jar.get(name(p))?.value;
    if (!v) continue;
    const [iv, tag, ciphertext, last4] = v.split(".");
    const key = iv && tag && ciphertext ? decryptSecret({ iv, tag, ciphertext }) : null;
    if (key) out[p] = { key, last4: last4 ?? key.slice(-4) };
  }
  return out;
}
