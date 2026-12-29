import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/server/auth";
import { loadAttempt } from "@/server/services/quiz";
import { QuizRunner } from "@/components/practice/quiz-runner";
import { aiConfigured } from "@/server/ai";

export const metadata = { title: "תרגול" };

export default async function AttemptPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ n?: string }> }) {
  const { id } = await params;
  const { n } = await searchParams;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const user = await requireUser();
  const data = await loadAttempt(user.id, id);
  if (!data) notFound();
  if (data.attempt.submittedAt) redirect(`/practice/report/${id}`);
  const adaptive = data.quiz.difficulty === "adaptive";
  return (
    <QuizRunner
      attemptId={id}
      title={data.quiz.title}
      mode={data.attempt.mode as "practice" | "exam"}
      adaptive={adaptive}
      adaptiveCount={adaptive ? Math.max(1, Math.min(data.questions.length, Number(n) || Math.floor(data.questions.length / 1.8))) : data.questions.length}
      timeLimitSec={data.quiz.timeLimitSec}
      startedAt={data.attempt.startedAt.toISOString()}
      aiReady={(await aiConfigured())}
      // Answers and explanations are intentionally NOT sent to the client.
      questions={data.questions.map((q) => ({ id: q.id, type: q.type, prompt: q.prompt, options: q.options, topicLabel: q.topicLabel, difficulty: q.difficulty, position: q.position }))}
      answers={data.answers.map((a) => ({ questionId: a.questionId, response: a.response, flagged: a.flagged, timeSpentSec: a.timeSpentSec, graded: a.score !== null || a.isCorrect !== null }))}
    />
  );
}
