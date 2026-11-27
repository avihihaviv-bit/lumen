"use server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { preferences, users } from "@/db/schema";
import { checkRateLimit, createSession, destroySession, hashPassword, verifyPassword } from "../auth";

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

export async function registerAction(_: AuthState, form: FormData): Promise<AuthState> {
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

export async function loginAction(_: AuthState, form: FormData): Promise<AuthState> {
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
