"use server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { dailyPlans } from "@/db/schema";
import { authedAction, uuid } from "../action";
import { getCurrentUser } from "../auth";
import { regeneratePlan } from "../services/plan";

export const togglePlanItem = authedAction(z.object({ planId: uuid, itemId: z.string().max(20), done: z.boolean() }), async ({ planId, itemId, done }, userId) => {
  const [plan] = await db.select().from(dailyPlans).where(and(eq(dailyPlans.id, planId), eq(dailyPlans.userId, userId)));
  if (!plan) return;
  const items = plan.items.map((i) => (i.id === itemId ? { ...i, done } : i));
  await db.update(dailyPlans).set({ items }).where(eq(dailyPlans.id, planId));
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
