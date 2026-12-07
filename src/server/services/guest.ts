import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "@/db";
import { preferences, users } from "@/db/schema";
import { createSession, hashPassword } from "../auth";
import { seedGuest } from "./demo-seed";

/** Creates an isolated guest account with example data and signs it in (sets the session cookie). */
export async function createGuestSession() {
  const id = randomBytes(6).toString("hex");
  const [u] = await db
    .insert(users)
    .values({ email: `guest-${id}@guest.lumen`, name: "אורח", passwordHash: await hashPassword(randomBytes(24).toString("base64url")) })
    .returning();
  await db.insert(preferences).values({ userId: u.id, onboardingCompleted: true });
  await seedGuest(u.id, "Asia/Jerusalem");
  await createSession(u.id);
}
