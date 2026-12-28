"use server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { dailyPlans, tasks } from "@/db/schema";
import { UserFacingError, authedAction, uuid } from "../action";
import { getCurrentUser } from "../auth";
import { regeneratePlan } from "../services/plan";

export const togglePlanItem = authedAction(z.object({ planId: uuid, itemId: z.string().max(20), done: z.boolean() }), async ({ planId, itemId, done }, userId) => {
  // Locked while it changes: two quick taps must not undo each other.
  await db.transaction(async (tx) => {
    const [plan] = await tx.select().from(dailyPlans).where(and(eq(dailyPlans.id, planId), eq(dailyPlans.userId, userId))).for("update");
    const item = plan?.items.find((i) => i.id === itemId);
    if (!plan || !item) throw new UserFacingError("התוכנית השתנתה. רעננו את העמוד ונסו שוב.");
    await tx.update(dailyPlans).set({ items: plan.items.map((i) => (i.id === itemId ? { ...i, done } : i)) }).where(eq(dailyPlans.id, planId));
    // A plan item that is a task is the same task everywhere: it must not stay open in the task list.
    if (item.taskId) await tx.update(tasks).set({ completedAt: done ? new Date() : null }).where(and(eq(tasks.id, item.taskId), eq(tasks.userId, userId)));
  });
  revalidatePath("/schedule");
  revalidatePath("/dashboard");
  revalidatePath("/coach");
});

export const regenerateTodayPlan = authedAction(z.object({}), async () => {
  const user = await getCurrentUser();
  if (!user) return null;
  const p = await regeneratePlan(user);
  revalidatePath("/dashboard");
  revalidatePath("/coach");
  return p;
});
