import "server-only";
import { notFound } from "next/navigation";
import { requireUser, requireUserId, getCurrentUser, type CurrentUser } from "./auth";
import { UserFacingError } from "./action";

/** Admins are listed in ADMIN_EMAILS (comma-separated). With none configured, nobody is an admin. */
export function isAdmin(email: string | null | undefined) {
  if (!email) return false;
  const list = (process.env.ADMIN_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes(email.toLowerCase());
}

/** For pages: non-admins get a plain 404 (the page's existence isn't revealed). */
export async function requireAdmin(): Promise<CurrentUser> {
  const u = await requireUser();
  if (!isAdmin(u.email)) notFound();
  return u;
}

/** For actions. */
export async function assertAdmin() {
  await requireUserId();
  const u = await getCurrentUser();
  if (!u || !isAdmin(u.email)) throw new UserFacingError("אין הרשאה");
  return u;
}
