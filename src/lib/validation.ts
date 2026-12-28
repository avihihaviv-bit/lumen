import { z } from "zod";

// Every message that isn't written by hand comes out in Hebrew.
z.config(z.locales.he());

/** What to show for input that didn't pass: the first problem in words, and the first problem of each field. */
export function firstIssues(error: z.ZodError) {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) fieldErrors[issue.path.join(".")] ??= issue.message;
  return { error: error.issues[0]?.message || "נתונים לא תקינים", fieldErrors };
}
