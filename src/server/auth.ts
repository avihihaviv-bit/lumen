import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt, lt } from "drizzle-orm";
import { db, isDemoDb } from "@/db";
import { preferences, sessions, users } from "@/db/schema";

export const SESSION_COOKIE = "lumen_session";
const SESSION_DAYS = 400;
const RENEW_WHEN_DAYS_LEFT = 15;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 12);
}
export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export async function createSession(userId: string, token: string = randomBytes(32).toString("base64url")) {
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db.insert(sessions).values({ id: sha256(token), userId, expiresAt }).onConflictDoNothing();
  // Opportunistic cleanup of this user's expired sessions.
  await db.delete(sessions).where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, new Date())));
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.id, sha256(token)));
  jar.delete(SESSION_COOKIE);
}

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
  prefs: typeof preferences.$inferSelect;
};

/** Resolves the logged-in user once per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const id = sha256(token);
  const lookup = () => db
    .select({ s: sessions, u: users, p: preferences })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(preferences, eq(preferences.userId, users.id))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date())))
    .limit(1);
  let row = (await lookup())[0];
  if (!row && isDemoDb()) {
    // Demo mode: each server instance keeps its own in-memory database (Vercel runs
    // several), so a guest created elsewhere is rebuilt here from the cookie alone.
    const { restoreDemoGuest } = await import("./services/guest");
    if (await restoreDemoGuest(token)) row = (await lookup())[0];
  }
  if (!row) return null;
  // Sliding expiration (DB side; cookie is refreshed on next login / mutation).
  if (row.s.expiresAt.getTime() - Date.now() < RENEW_WHEN_DAYS_LEFT * 864e5) {
    await db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5) })
      .where(eq(sessions.id, id));
  }
  let prefs = row.p;
  if (!prefs) {
    [prefs] = await db.insert(preferences).values({ userId: row.u.id }).onConflictDoNothing().returning();
    if (!prefs) [prefs] = await db.select().from(preferences).where(eq(preferences.userId, row.u.id));
  }
  return { id: row.u.id, email: row.u.email, name: row.u.name, prefs };
});

export async function requireUser(): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  return u;
}

/** For server actions / route handlers: throws instead of redirecting. */
export async function requireUserId(): Promise<string> {
  const u = await getCurrentUser();
  if (!u) throw new AuthError();
  return u.id;
}

export class AuthError extends Error {
  constructor() {
    super("Not authenticated");
  }
}

// ── Best-effort login throttling (per instance). For multi-instance production
// deployments, back this with a shared store (e.g. Upstash Redis).
const attempts = new Map<string, { count: number; until: number }>();
export function checkRateLimit(key: string, max = 8, windowMs = 10 * 60_000) {
  const now = Date.now();
  // Old entries are dropped, so the list doesn't grow for ever.
  if (attempts.size > 5000) for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
  const a = attempts.get(key);
  if (!a || a.until < now) {
    attempts.set(key, { count: 1, until: now + windowMs });
    return true;
  }
  a.count++;
  return a.count <= max;
}
/** After a correct password: earlier tries don't count against the next login. */
export const clearRateLimit = (key: string) => void attempts.delete(key);
