"use server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { preferences, users } from "@/db/schema";
import { authedAction, hhmm, UserFacingError } from "../action";

export const setTheme = authedAction(z.object({ theme: z.enum(["light", "dark", "system"]) }), async ({ theme }, userId) => {
  await db.update(preferences).set({ theme, updatedAt: new Date() }).where(eq(preferences.userId, userId));
  (await cookies()).set("lumen_theme", theme, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
});

/** A wrong time zone would break every date in the app. */
function validZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return !!tz;
  } catch {
    return false;
  }
}

const availability = z.array(z.number().int().min(0).max(720)).length(7);

export const updatePreferences = authedAction(
  z.object({
    name: z.string().trim().min(1, "נא להזין שם").max(60).optional(),
    locale: z.enum(["he", "en"]).optional(),
    grade: z.string().max(40).nullish(),
    dailyGoalMinutes: z.number().int().min(5).max(600).optional(),
    availability: availability.optional(),
    learningGoals: z.string().max(2000).optional(),
    learningStyle: z.string().max(500).optional(),
    timezone: z.string().max(64).refine(validZone, "אזור זמן לא תקין").optional(),
    onboardingCompleted: z.boolean().optional(),
    notifications: z
      .object({
        dailyGoal: z.boolean(),
        exams: z.boolean(),
        reviews: z.boolean(),
        tasks: z.boolean(),
        achievements: z.boolean(),
        streak: z.boolean(),
        browserPush: z.boolean(),
        reminderTime: hhmm,
      })
      .optional(),
    scroly: z
      .object({
        enabled: z.boolean(),
        intervalMinutes: z.number().int().min(5).max(180),
        quietStart: hhmm,
        quietEnd: hhmm,
        dailyScrollLimitMinutes: z.number().int().min(0).max(1440),
      })
      .optional(),
  }),
  async ({ name, ...rest }, userId) => {
    if (name) await db.update(users).set({ name }).where(eq(users.id, userId));
    const set = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
    if (Object.keys(set).length) await db.update(preferences).set({ ...set, updatedAt: new Date() }).where(eq(preferences.userId, userId));
    if (rest.locale) (await cookies()).set("lumen_locale", rest.locale, { path: "/", maxAge: 60 * 60 * 24 * 365 });
    revalidatePath("/", "layout");
  },
);

export const deleteAccount = authedAction(z.object({ confirmEmail: z.string().trim().toLowerCase() }), async ({ confirmEmail }, userId) => {
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u || u.email !== confirmEmail) throw new UserFacingError("האימייל אינו תואם");
  // ON DELETE CASCADE removes every row owned by the user.
  await db.delete(users).where(eq(users.id, userId));
  const jar = await cookies();
  jar.delete("lumen_session");
});
