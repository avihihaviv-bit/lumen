import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db, isDemoDb } from "@/db";
import { preferences, sessions, users } from "@/db/schema";
import { createSession, hashPassword } from "../auth";
import { seedGuest } from "./demo-seed";

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

/** Deterministic user id for a guest token, so any server instance derives the same account. */
function guestIdFor(token: string) {
  const h = createHash("sha256").update(`lumen-guest:${token}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/**
 * Makes sure the guest for this token exists in this instance's database
 * (creating it with example data if not) and that the session row exists.
 * The token is a random 256-bit secret held only in an httpOnly cookie.
 */
async function ensureGuest(token: string) {
  const id = guestIdFor(token);
  const inserted = await db
    .insert(users)
    .values({ id, email: `guest-${id.slice(0, 12)}@guest.lumen`, name: "אורח", passwordHash: await hashPassword(randomBytes(24).toString("base64url")) })
    .onConflictDoNothing()
    .returning({ id: users.id });
  if (inserted.length) {
    await db.insert(preferences).values({ userId: id, onboardingCompleted: true }).onConflictDoNothing();
    // Example content only for the in-memory demo; with a real database the user starts clean.
    if (isDemoDb()) await seedGuest(id, "Asia/Jerusalem");
  }
  await db
    .insert(sessions)
    .values({ id: createHash("sha256").update(token).digest("hex"), userId: id, expiresAt: new Date(Date.now() + 400 * 864e5) })
    .onConflictDoNothing();
  return id;
}

/** New guest: random token → account → httpOnly cookie. */
export async function createGuestSession() {
  const token = randomBytes(32).toString("base64url");
  const id = await ensureGuest(token);
  await createSession(id, token);
}

/** Called when a demo-mode session cookie isn't known to this server instance. */
export async function restoreDemoGuest(token: string) {
  if (!TOKEN_RE.test(token)) return false;
  try {
    await ensureGuest(token);
    return true;
  } catch (e) {
    console.error("[guest restore]", e);
    return false;
  }
}
