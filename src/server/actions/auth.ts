"use server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { preferences, users } from "@/db/schema";
import { randomBytes } from "node:crypto";
import { checkRateLimit, createSession, destroySession, hashPassword, verifyPassword } from "../auth";
import { seedGuest } from "../services/demo-seed";

export type AuthState = { error?: string; fieldErrors?: Record<string, string> } | undefined;

const registerSchema = z.object({
  name: z.string().trim().min(1, "נא להזין שם").max(60),
  email: z.string().trim().toLowerCase().email("אימייל לא תקין").max(200),
  password: z.string().min(8, "לפחות 8 תווים").max(200),
});
const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("אימייל לא תקין"),
  password: z.string().min(1, "נא להזין סיסמה"),
});

function fieldErrors(e: z.ZodError) {
  const out: Record<string, string> = {};
  for (const i of e.issues) out[String(i.path[0])] ??= i.message;
  return out;
}

async function clientKey(email: string) {
  const h = await headers();
  return `${h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local"}:${email}`;
}

const DB_DOWN = "השירות אינו זמין כרגע (בעיה בחיבור לבסיס הנתונים). נסו שוב בעוד רגע. אם זה נמשך, בדקו את /api/health.";

export async function registerAction(prev: AuthState, form: FormData): Promise<AuthState> {
  try {
    return await register(prev, form);
  } catch (e) {
    if (isRedirect(e)) throw e;
    console.error("[register]", e);
    return { error: DB_DOWN };
  }
}

export async function loginAction(prev: AuthState, form: FormData): Promise<AuthState> {
  try {
    return await login(prev, form);
  } catch (e) {
    if (isRedirect(e)) throw e;
    console.error("[login]", e);
    return { error: DB_DOWN };
  }
}

/** Next.js implements redirect() by throwing; those must pass through. */
function isRedirect(e: unknown) {
  return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT");
}

async function register(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { name, email, password } = parsed.data;
  if (!checkRateLimit(await clientKey("register"), 10)) return { error: "יותר מדי ניסיונות. נסו שוב בעוד כמה דקות." };
  const exists = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (exists.length) return { fieldErrors: { email: "האימייל כבר רשום" } };
  const [u] = await db.insert(users).values({ email, name, passwordHash: await hashPassword(password) }).returning();
  const locale = form.get("locale") === "en" ? "en" : "he";
  const tz = typeof form.get("tz") === "string" && form.get("tz") ? String(form.get("tz")).slice(0, 64) : "Asia/Jerusalem";
  await db.insert(preferences).values({ userId: u.id, locale, timezone: isValidTz(tz) ? tz : "Asia/Jerusalem" });
  await createSession(u.id);
  redirect("/onboarding");
}

async function login(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { email, password } = parsed.data;
  if (!checkRateLimit(await clientKey(email))) return { error: "יותר מדי ניסיונות. נסו שוב בעוד כמה דקות." };
  const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  // Constant-ish work even when the user doesn't exist.
  const ok = await verifyPassword(password, u?.passwordHash ?? "$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv");
  if (!u || !ok) return { error: "אימייל או סיסמה שגויים" };
  await createSession(u.id);
  redirect("/dashboard");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

function isValidTz(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * One-click guest access: creates a throwaway account with example data and signs in.
 * No email or password needed. The account is real (isolated like any other).
 */
export async function guestLoginAction(): Promise<AuthState> {
  try {
    if (!checkRateLimit(await clientKey("guest"), 20)) return { error: "יותר מדי ניסיונות. נסו שוב בעוד כמה דקות." };
    const id = randomBytes(6).toString("hex");
    const [u] = await db
      .insert(users)
      .values({ email: `guest-${id}@guest.lumen`, name: "אורח", passwordHash: await hashPassword(randomBytes(24).toString("base64url")) })
      .returning();
    await db.insert(preferences).values({ userId: u.id, onboardingCompleted: true });
    await seedGuest(u.id, "Asia/Jerusalem");
    await createSession(u.id);
  } catch (e) {
    if (isRedirect(e)) throw e;
    console.error("[guest]", e);
    return { error: DB_DOWN };
  }
  redirect("/dashboard");
}
