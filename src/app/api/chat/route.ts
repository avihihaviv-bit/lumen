import { smartCoachText } from "@/server/services/smart";
import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { conversations, messages, methodSessions } from "@/db/schema";
import { getCurrentUser } from "@/server/auth";
import { AIError, getAI, recordUsage, type AIMessage } from "@/server/ai";
import { buildStudentContext } from "@/server/ai/context";
import { coachSystemPrompt, feynmanSystemPrompt, tutorSystemPrompt, TUTOR_MODES, type TutorMode } from "@/server/ai/prompts";
import { uploadSchema, uploadsToParts } from "@/server/uploads";
import { getTodayPlan } from "@/server/services/plan";
import { getInsights } from "@/server/services/analytics";
import { assertTopic } from "@/server/ownership";
import { firstIssues } from "@/lib/validation";
import { UserFacingError } from "@/server/action";
import { grantXp, evaluateAchievements } from "@/server/services/xp";
import { XP_RULES } from "@/lib/domain/gamification";

export const runtime = "nodejs";
export const maxDuration = 300;

const bodySchema = z.object({
  conversationId: z.string().uuid().nullish(),
  kind: z.enum(["tutor", "coach", "feynman"]).default("tutor"),
  mode: z.enum(Object.keys(TUTOR_MODES) as [TutorMode, ...TutorMode[]]).default("guided"),
  topicId: z.string().uuid().nullish(),
  message: z.string().trim().min(1, "ההודעה ריקה").max(20000, "ההודעה ארוכה מדי. אפשר עד 20,000 תווים."),
  files: z.array(uploadSchema).max(3).default([]),
});

function errorResponse(status: number, message: string, code = "error") {
  return Response.json({ error: message, code }, { status });
}

/**
 * Streaming chat endpoint for the tutor, coach and Feynman partner.
 * Protocol: first line is a JSON header ({"conversationId": "..."}), then raw text deltas.
 * A mid-stream failure is signalled with a trailing "\n[[ERROR]]<message>".
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return errorResponse(401, "נדרשת התחברות");
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch (e) {
    return errorResponse(400, e instanceof z.ZodError ? firstIssues(e).error : "בקשה לא תקינה");
  }

  let ai;
  let parts;
  let topic;
  try {
    ai = await getAI(user.id);
    parts = uploadsToParts(body.files);
    topic = await assertTopic(user.id, body.topicId);
  } catch (e) {
    if (e instanceof AIError) return errorResponse(e.code === "usage_limit" ? 429 : 503, e.userMessage, e.code);
    if (e instanceof UserFacingError) return errorResponse(400, e.message);
    throw e;
  }

  // Conversation (owned by user)
  let convId = body.conversationId ?? null;
  if (convId) {
    const [c] = await db.select().from(conversations).where(and(eq(conversations.id, convId), eq(conversations.userId, user.id)));
    if (!c) return errorResponse(404, "השיחה לא נמצאה");
    await db.update(conversations).set({ mode: body.mode, updatedAt: new Date(), topicId: topic?.id ?? c.topicId }).where(eq(conversations.id, convId));
  } else {
    const [c] = await db
      .insert(conversations)
      .values({ userId: user.id, kind: body.kind, mode: body.mode, topicId: topic?.id ?? null, subjectId: topic?.subjectId ?? null, title: body.message.slice(0, 80) })
      .returning();
    convId = c.id;
  }

  const history = await db.select().from(messages).where(eq(messages.conversationId, convId)).orderBy(asc(messages.createdAt));
  const [userMsg] = await db.insert(messages).values({
    userId: user.id,
    conversationId: convId,
    role: "user",
    content: body.message,
    attachments: body.files.map((f) => ({ name: f.name, mediaType: f.mediaType, size: f.size })),
  }).returning({ id: messages.id });

  const ctx = await buildStudentContext(user, topic?.id);
  let system: string;
  if (body.kind === "coach") {
    const [plan, insights] = await Promise.all([getTodayPlan(user), getInsights(user)]);
    const planText = plan.items.length
      ? `${plan.summary}\n` + plan.items.map((i) => `- ${i.done ? "[בוצע] " : ""}${i.title} (${i.minutes} דק׳) — ${i.reasons.join("; ")}`).join("\n")
      : plan.summary;
    const insightsText = insights.length ? insights.map((i) => `- ${i.title}: ${i.detail}`).join("\n") : "אין עדיין מספיק נתונים לתובנות.";
    const smart = await smartCoachText(user.id, user.prefs.timezone ?? "Asia/Jerusalem");
    system =
      coachSystemPrompt(ctx, planText, insightsText) +
      `\n\nנתוני מערכת הלימוד החכמה (תרגולים אמיתיים של התלמיד):\n${smart}\n\nכמאמן לימודים: זהה במה התלמיד מתקשה, המלץ על שיטת הלמידה המתאימה לכל נושא (מתוך השיטות במערכת), והבחן בין הבנה לשינון. כשהתלמיד שואל על תרגיל — אל תיתן מיד את התשובה: תן לו לנסות, ותן רמזים הדרגתיים. אפשר להפנות לעמודים: /study/today (מה ללמוד היום), /study/progress (התקדמות), /study/<מקצוע>/<שיטה>.`;
  } else if (body.kind === "feynman") {
    system = feynmanSystemPrompt(topic?.name ?? "הנושא שהתלמיד בחר", ctx);
  } else system = tutorSystemPrompt(body.mode, ctx);

  // Keep the last 30 turns (attachments are only sent with the current message).
  const msgs: AIMessage[] = history.slice(-30).map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
  // A conversation sent to the model starts with the student.
  while (msgs[0]?.role === "assistant") msgs.shift();
  msgs.push({ role: "user", content: parts.length ? [...parts, { type: "text", text: body.message }] : body.message });

  const encoder = new TextEncoder();
  const conversationId = convId;
  // Stopped or left: the answer ends, and the part that was already written stays in the conversation.
  const stopped = new AbortController();
  let written = "";
  const stream = new ReadableStream({
    cancel() {
      stopped.abort();
    },
    async start(controller) {
      controller.enqueue(encoder.encode(JSON.stringify({ conversationId }) + "\n"));
      try {
        const result = await ai.stream({ system, messages: msgs, effort: body.mode === "quick" || body.mode === "conversation" || body.mode === "guided" ? "low" : "medium", signal: stopped.signal }, (delta) => {
          written += delta;
          controller.enqueue(encoder.encode(delta));
        });
        await db.insert(messages).values({ userId: user.id, conversationId, role: "assistant", content: result.text });
        await recordUsage(user.id, body.kind, result.usage);
        // Feynman summary → record a method session with the coverage score.
        if (body.kind === "feynman" && body.message === "סיכום") {
          const m = result.text.match(/ציון[^0-9\n]{0,20}([0-9]{1,3})/);
          const score = m ? Math.min(100, Number(m[1])) : null;
          await db.insert(methodSessions).values({ userId: user.id, method: "feynman", topicId: topic?.id ?? null, input: "", result: { conversationId, feedback: result.text }, score });
          await grantXp(user.id, "method_session", `feynman:${conversationId}`, XP_RULES.methodSession);
          await evaluateAchievements(user.id, user.prefs.timezone);
        }
      } catch (e) {
        if (stopped.signal.aborted && written.trim()) {
          await db.insert(messages).values({ userId: user.id, conversationId, role: "assistant", content: written }).catch(() => {});
          return;
        }
        // Drop the unanswered question so a retry doesn't duplicate it in the history.
        await db.delete(messages).where(eq(messages.id, userMsg.id)).catch(() => {});
        if (stopped.signal.aborted) return;
        const msg = e instanceof AIError ? e.userMessage : "התשובה נקטעה. נסו שוב.";
        controller.enqueue(encoder.encode(`\n[[ERROR]]${msg}`));
      } finally {
        if (!stopped.signal.aborted) controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
