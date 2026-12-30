import "server-only";
import { and, asc, count, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { db, rowsOf } from "@/db";
import {
  attemptAnswers,
  dailyPlans,
  exams,
  flashcards,
  preferences,
  quizQuestions,
  studySessions,
  subjects,
  tasks,
  topicMastery,
  topics,
  type PlanItem,
} from "@/db/schema";
import { generatePlan, type PlannerInput, type PlannerTopic } from "@/lib/domain/planner";
import type { MethodKey, SubjectKind } from "@/lib/domain/methods";
import { localDateISO, localWeekday } from "@/lib/dates";
import type { CurrentUser } from "../auth";
import { studyMinutesByDay } from "./stats";

export async function loadTopicsWithMastery(userId: string): Promise<PlannerTopic[]> {
  const rows = await db
    .select({ t: topics, s: subjects, m: topicMastery })
    .from(topics)
    .innerJoin(subjects, eq(subjects.id, topics.subjectId))
    .leftJoin(topicMastery, eq(topicMastery.topicId, topics.id))
    .where(eq(topics.userId, userId))
    .orderBy(asc(subjects.name), asc(topics.position));
  const due = await db
    .select({ topicId: flashcards.topicId, n: count() })
    .from(flashcards)
    .where(and(eq(flashcards.userId, userId), lte(flashcards.dueAt, new Date())))
    .groupBy(flashcards.topicId);
  const dueMap = new Map(due.map((d) => [d.topicId, d.n]));
  return rows.map(({ t, s, m }) => ({
    id: t.id,
    name: t.name,
    subjectId: s.id,
    subjectName: s.name,
    subjectKind: s.kind as SubjectKind,
    difficulty: t.difficulty,
    understanding: m?.understanding ?? 0,
    attempts: m?.attempts ?? 0,
    level: (m?.level ?? "none") as PlannerTopic["level"],
    failStreak: m?.failStreak ?? 0,
    stabilityDays: m?.stabilityDays ?? 1,
    lastSuccessAt: m?.lastSuccessAt ?? null,
    dueCards: dueMap.get(t.id) ?? 0,
  }));
}

/**
 * Method effectiveness for this student: accuracy on questions about a topic
 * within 72h after a study session that used a given method.
 */
export async function methodEffectiveness(userId: string): Promise<PlannerInput["effectiveness"]> {
  const rows = await db.execute<{ method: string; avg: number; n: number }>(sql`
    select s.method as method, avg(coalesce(a.score, case when a.is_correct then 1 else 0 end))::float as avg, count(distinct s.id)::int as n
    from ${studySessions} s
    join ${quizQuestions} q on q.topic_id = s.topic_id and q.user_id = s.user_id
    join ${attemptAnswers} a on a.question_id = q.id and a.user_id = s.user_id
    join quiz_attempts qa on qa.id = a.attempt_id
    where s.user_id = ${userId} and s.topic_id is not null and s.method <> 'general'
      and qa.submitted_at between s.started_at and s.started_at + interval '72 hours'
    group by s.method
  `);
  const out: NonNullable<PlannerInput["effectiveness"]> = {};
  for (const r of rowsOf<{ method: string; avg: number; n: number }>(rows)) out[r.method as MethodKey] = { avg: Number(r.avg), n: Number(r.n) };
  return out;
}

export async function buildPlannerInput(user: CurrentUser): Promise<PlannerInput> {
  // Read preferences fresh — the request-cached user may predate an update in this request.
  const [prefs] = await db.select().from(preferences).where(eq(preferences.userId, user.id));
  const tz = prefs?.timezone ?? user.prefs.timezone;
  const availability = prefs?.availability ?? user.prefs.availability;
  const today = localDateISO(new Date(), tz);
  const weekday = localWeekday(new Date(), tz);
  const [topicList, examRows, taskRows, [due], effectiveness, minutesToday] = await Promise.all([
    loadTopicsWithMastery(user.id),
    db.select().from(exams).where(and(eq(exams.userId, user.id), gte(exams.date, today))),
    db.select().from(tasks).where(and(eq(tasks.userId, user.id), isNull(tasks.completedAt))),
    db.select({ n: count() }).from(flashcards).where(and(eq(flashcards.userId, user.id), lte(flashcards.dueAt, new Date()))),
    methodEffectiveness(user.id),
    studyMinutesByDay(user.id, tz, today),
  ]);
  return {
    today,
    budgetMinutes: availability[weekday] ?? 0,
    topics: topicList,
    exams: examRows.map((e) => ({ id: e.id, title: e.title, date: e.date, subjectId: e.subjectId, topicIds: e.topicIds })),
    tasks: taskRows.map((t) => ({
      id: t.id,
      title: t.title,
      dueDate: t.dueDate,
      priority: t.priority,
      estimatedMinutes: t.estimatedMinutes,
      size: t.size as "big" | "medium" | "small",
    })),
    dueCardsTotal: due.n,
    studiedToday: minutesToday.get(today) ?? 0,
    effectiveness,
  };
}

/** Returns today's plan, generating it on first access each day. */
export async function getTodayPlan(user: CurrentUser) {
  const today = localDateISO(new Date(), user.prefs.timezone);
  const [existing] = await db
    .select()
    .from(dailyPlans)
    .where(and(eq(dailyPlans.userId, user.id), eq(dailyPlans.date, today)))
    .limit(1);
  if (existing) return existing;
  return regeneratePlan(user);
}

export async function regeneratePlan(user: CurrentUser) {
  const input = await buildPlannerInput(user);
  // Keep completion state of items that still exist after regeneration.
  const [old] = await db
    .select()
    .from(dailyPlans)
    .where(and(eq(dailyPlans.userId, user.id), eq(dailyPlans.date, input.today)))
    .limit(1);
  const doneKeys = new Set((old?.items ?? []).filter((i) => i.done).map(itemKey));
  const out = generatePlan({ ...input, studiedToday: 0 });
  const fresh: PlanItem[] = out.items.map((i) => ({ ...i, done: doneKeys.has(itemKey(i)) }));
  // What was already done today stays in the list, also when the new plan no longer needs it.
  const keys = new Set(fresh.map(itemKey));
  const items = [...(old?.items ?? []).filter((i) => i.done && !keys.has(itemKey(i))).map((i) => ({ ...i, id: `done-${i.id.replace(/^(done-)+/, "")}` })), ...fresh];
  const values = { userId: user.id, date: input.today, items, budgetMinutes: out.budgetMinutes, summary: out.summary };
  const [row] = await db
    .insert(dailyPlans)
    .values(values)
    .onConflictDoUpdate({ target: [dailyPlans.userId, dailyPlans.date], set: { items, budgetMinutes: out.budgetMinutes, summary: out.summary } })
    .returning();
  return row;
}

// Two exams in the same week are two different simulations.
const itemKey = (i: PlanItem) => `${i.kind}:${i.topicId ?? ""}:${i.taskId ?? ""}:${i.kind === "exam_prep" ? i.title : ""}`;

/** Changes today's plan after something in it was edited or deleted elsewhere. Return null to take an item out. */
export async function editTodayPlan(userId: string, change: (i: PlanItem) => PlanItem | null) {
  await db.transaction(async (tx) => {
    const [plan] = await tx.select().from(dailyPlans).where(eq(dailyPlans.userId, userId)).orderBy(desc(dailyPlans.date)).limit(1).for("update");
    if (!plan) return;
    const items = plan.items.map(change).filter((i): i is PlanItem => i !== null);
    if (items.length !== plan.items.length || items.some((x, k) => x !== plan.items[k])) await tx.update(dailyPlans).set({ items }).where(eq(dailyPlans.id, plan.id));
  });
}
