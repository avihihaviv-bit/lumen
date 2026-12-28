import "server-only";
import { z } from "zod";
import { firstIssues } from "@/lib/validation";
import { AuthError, requireUserId } from "./auth";
import { AIError } from "./ai/errors";

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * Wraps a server action with authentication, zod validation and uniform errors.
 * The handler always receives the authenticated user id — never trust ids from the client
 * for ownership; every query must also filter by this userId.
 */
export function authedAction<S extends z.ZodType, R>(schema: S, handler: (input: z.infer<S>, userId: string) => Promise<R>) {
  return async (raw: z.input<S>): Promise<ActionResult<R>> => {
    let userId: string;
    try {
      userId = await requireUserId();
    } catch {
      return { ok: false, error: "נדרשת התחברות" };
    }
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, ...firstIssues(parsed.error) };
    }
    try {
      return { ok: true, data: await handler(parsed.data, userId) };
    } catch (e) {
      if (e instanceof AuthError) return { ok: false, error: "נדרשת התחברות" };
      if (e instanceof AIError) return { ok: false, error: e.userMessage };
      if (e instanceof UserFacingError) return { ok: false, error: e.message };
      console.error("[action]", e);
      return { ok: false, error: "משהו השתבש. נסו שוב." };
    }
  };
}

/** Throw inside handlers for an error message that is safe to show. */
export class UserFacingError extends Error {}

export const uuid = z.string().uuid();
export const optionalUuid = z.string().uuid().nullish().or(z.literal("").transform(() => null));
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "תאריך לא תקין").refine((s) => {
  // 2026-02-31 looks like a date but isn't one.
  const d = new Date(s + "T12:00:00Z");
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s && s >= "1900-01-01";
}, "תאריך לא תקין");
export const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "נא לבחור שעה");
