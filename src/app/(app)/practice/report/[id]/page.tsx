import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronRight, Clock, Lightbulb, ListChecks, MinusCircle, Sparkles, Target, TrendingUp, XCircle } from "lucide-react";
import { requireUser } from "@/server/auth";
import { loadAttempt, type FullReport } from "@/server/services/quiz";
import { Card, CardHeader, StatTile } from "@/components/ui/card";
import { Alert, Badge, Progress, Ring } from "@/components/ui/misc";
import { Markdown } from "@/components/markdown";
import { MistakeSelect, ReportActions } from "@/components/practice/report-actions";
import { SelfGradeInline } from "@/components/practice/self-grade-inline";
import { getT } from "@/server/i18n";
import { cn } from "@/lib/cn";

export const metadata = { title: "דוח ביצועים" };

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const user = await requireUser();
  const t = await getT();
  const data = await loadAttempt(user.id, id);
  if (!data) notFound();
  if (!data.attempt.submittedAt) redirect(`/practice/attempt/${id}`);
  const { attempt, quiz } = data;
  const report = (attempt.report ?? { byTopic: [], mistakes: {}, strong: [], weak: [], plan: [] }) as FullReport;
  const answers = new Map(data.answers.map((a) => [a.questionId, a]));
  const questions = report.adaptive ? data.questions.filter((q) => answers.has(q.id)) : data.questions;
  const total = questions.length;
  const score = Math.round(attempt.score ?? 0);
  const pendingSelf = questions.filter((q) => {
    const a = answers.get(q.id);
    return a?.response && a.score === null;
  }).length;
  const times = questions.map((q) => answers.get(q.id)?.timeSpentSec ?? 0);
  const maxTime = Math.max(30, ...times);
  const avgTime = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;
  const mistakeEntries = Object.entries(report.mistakes).sort((a, b) => b[1] - a[1]);
  const mistakeTotal = mistakeEntries.reduce((a, [, n]) => a + n, 0);
  const itemMap = new Map((report.items ?? []).map((i) => [i.questionId, i]));
  const tone = score >= 85 ? "text-success" : score >= 60 ? "text-primary" : "text-warning";
  const answerText = (type: string, options: string[], v: string | null) => (v == null || v === "" ? "—" : type === "mcq" ? (options[Number(v)] ?? v) : type === "tf" ? (v === "true" ? "נכון" : "לא נכון") : v);

  return (
    <div className="space-y-6">
      <Link href="/practice" className="inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg">
        <ChevronRight className="h-4 w-4 ltr:rotate-180" /> מרכז התרגול
      </Link>

      <section className="card p-6 sm:p-8 flex flex-col gap-6 md:flex-row md:items-center">
        <div className={tone}>
          <Ring value={score} size={130} stroke={12}>
            <div>
              <div className="text-3xl font-bold">{score}</div>
              <div className="text-xs text-fg-muted">ציון</div>
            </div>
          </Ring>
        </div>
        <div className="flex-1">
          <div className="flex flex-wrap gap-2 mb-2">
            <Badge tone={attempt.mode === "exam" ? "danger" : "primary"}>{attempt.mode === "exam" ? "סימולציית מבחן" : "תרגול"}</Badge>
            {report.adaptive && <Badge tone="accent">אדפטיבי</Badge>}
          </div>
          <h1 className="text-2xl font-bold">{quiz.title}</h1>
          <p className="mt-2 text-sm text-fg-muted">
            {score >= 85 ? "ביצוע מצוין! הנושאים האלה בשליטה טובה." : score >= 60 ? "בסיס טוב — יש כמה נקודות לחזק." : "יש פערים שכדאי לסגור — הדוח מראה בדיוק איפה."}
          </p>
          {report.aiSummary && <p className="mt-3 text-sm leading-relaxed">{report.aiSummary}</p>}
          <div className="mt-4">
            <ReportActions attemptId={attempt.id} quizId={quiz.id} />
          </div>
        </div>
      </section>

      {pendingSelf > 0 && <Alert tone="warning" title={`${pendingSelf} שאלות פתוחות ממתינות לדירוג עצמי`}>הציון יתעדכן אחרי שתדרגו אותן (גללו לשאלות).</Alert>}
      {report.aiError && <Alert tone="warning" title="ניתוח ה-AI לא הושלם">הדוח מבוסס על ניתוח לפי כללים. אפשר לסווג את הטעויות ידנית למטה.</Alert>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="נכונות" value={attempt.correct} hint={`מתוך ${total}`} icon={<CheckCircle2 className="h-5 w-5" />} tone="success" />
        <StatTile label="שגויות" value={attempt.incorrect} icon={<XCircle className="h-5 w-5" />} tone="danger" />
        <StatTile label="ללא מענה" value={attempt.unanswered} icon={<MinusCircle className="h-5 w-5" />} tone="warning" />
        <StatTile label="זמן כולל" value={attempt.durationSec < 60 ? `${attempt.durationSec} שנ׳` : `${Math.round(attempt.durationSec / 60)} דק׳`} hint={`ממוצע ${avgTime} שנ׳ לשאלה`} icon={<Clock className="h-5 w-5" />} tone="accent" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="ביצועים לפי נושא" icon={<Target className="h-4 w-4" />} />
          <ul className="space-y-3">
            {report.byTopic.map((tp) => {
              const pct = tp.total ? Math.round((tp.correct / tp.total) * 100) : 0;
              return (
                <li key={tp.label}>
                  <div className="flex justify-between text-sm mb-1">
                    <span>{tp.label}</span>
                    <span className="tabular-nums text-fg-muted">
                      {tp.correct}/{tp.total} · {pct}%
                    </span>
                  </div>
                  <Progress value={pct} tone={pct >= 80 ? "success" : pct >= 60 ? "primary" : "danger"} label={tp.label} />
                </li>
              );
            })}
          </ul>
          <div className="mt-5 grid sm:grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-success-soft/60 p-3">
              <div className="font-semibold text-success mb-1">נושאים חזקים</div>
              <div className="text-fg-muted">{report.strong.length ? report.strong.join(", ") : "—"}</div>
            </div>
            <div className="rounded-xl bg-danger-soft/60 p-3">
              <div className="font-semibold text-danger mb-1">נושאים לחיזוק</div>
              <div className="text-fg-muted">{report.weak.length ? report.weak.join(", ") : "—"}</div>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="סוגי טעויות" icon={<AlertTriangle className="h-4 w-4" />} subtitle={mistakeTotal ? `${mistakeTotal} טעויות סווגו` : undefined} />
          {mistakeEntries.length ? (
            <ul className="space-y-3">
              {mistakeEntries.map(([k, n]) => (
                <li key={k}>
                  <div className="flex justify-between text-sm mb-1">
                    <span>{t.mistakes[k as keyof typeof t.mistakes] ?? k}</span>
                    <span className="tabular-nums text-fg-muted">{n}</span>
                  </div>
                  <Progress value={n} max={mistakeTotal} tone="warning" label={k} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fg-muted">{attempt.incorrect ? "הטעויות טרם סווגו — אפשר לסווג ידנית בכל שאלה." : "לא היו טעויות. 🎉"}</p>
          )}
          <div className="mt-6">
            <div className="text-sm font-semibold mb-2">זמן לכל שאלה</div>
            <div className="flex items-end gap-1 h-24" role="img" aria-label="זמן בשניות לכל שאלה">
              {questions.map((q, i) => {
                const a = answers.get(q.id);
                const ok = (a?.score ?? 0) >= 0.6;
                return (
                  <div key={q.id} className="flex-1 flex flex-col items-center gap-1" title={`שאלה ${i + 1}: ${times[i]} שנ׳`}>
                    <div className={cn("w-full rounded-t", !a?.response ? "bg-warning/60" : ok ? "bg-success/70" : "bg-danger/70")} style={{ height: `${Math.max(4, (times[i] / maxTime) * 80)}px` }} />
                    <span className="text-[9px] text-fg-subtle">{i + 1}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="תוכנית שיפור אישית" icon={<TrendingUp className="h-4 w-4" />} />
        <ol className="space-y-2">
          {report.plan.map((p, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary">{i + 1}</span>
              <span className="leading-relaxed">{p}</span>
            </li>
          ))}
        </ol>
      </Card>

      <section>
        <h2 className="mb-3 flex items-center gap-2 font-semibold">
          <ListChecks className="h-5 w-5" /> סקירת שאלות
        </h2>
        <div className="space-y-3">
          {questions.map((q, i) => {
            const a = answers.get(q.id);
            const ok = a?.score != null && a.score >= 0.6;
            const unanswered = !a?.response;
            const item = itemMap.get(q.id);
            return (
              <details key={q.id} className="card group" open={!ok && i < 8}>
                <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
                  {unanswered ? <MinusCircle className="h-5 w-5 shrink-0 text-warning" /> : a?.score == null ? <Clock className="h-5 w-5 shrink-0 text-fg-muted" /> : ok ? <CheckCircle2 className="h-5 w-5 shrink-0 text-success" /> : <XCircle className="h-5 w-5 shrink-0 text-danger" />}
                  <span className="text-sm font-medium line-clamp-1 flex-1" dir="auto">
                    {i + 1}. {q.prompt}
                  </span>
                  {a?.flagged && <Badge tone="warning">סומנה</Badge>}
                  <span className="text-xs text-fg-subtle tabular-nums">{a?.timeSpentSec ?? 0} שנ׳</span>
                </summary>
                <div className="border-t border-border p-4 space-y-3 text-sm">
                  <Markdown text={q.prompt} />
                  {q.type === "mcq" && (
                    <ul className="space-y-1">
                      {q.options.map((o, j) => (
                        <li key={j} className={cn("rounded-lg px-3 py-1.5", String(j) === q.answer ? "bg-success-soft text-success font-medium" : String(j) === a?.response ? "bg-danger-soft text-danger" : "bg-subtle")} dir="auto">
                          {o}
                        </li>
                      ))}
                    </ul>
                  )}
                  {q.type !== "mcq" && (
                    <div className="grid sm:grid-cols-2 gap-2">
                      <div className="rounded-lg bg-subtle p-3">
                        <div className="text-xs text-fg-muted mb-1">התשובה שלך</div>
                        <div dir="auto" className="whitespace-pre-wrap">{answerText(q.type, q.options, a?.response ?? null)}</div>
                      </div>
                      <div className="rounded-lg bg-success-soft/60 p-3">
                        <div className="text-xs text-fg-muted mb-1">{q.type === "open" ? "תשובה לדוגמה" : "התשובה הנכונה"}</div>
                        <div dir="auto" className="whitespace-pre-wrap">{answerText(q.type, q.options, q.answer)}</div>
                      </div>
                    </div>
                  )}
                  {a?.feedback && (
                    <div className="rounded-lg border border-primary/30 bg-primary-soft/30 p-3">
                      <Markdown text={a.feedback} />
                    </div>
                  )}
                  {q.explanation && (
                    <div>
                      <div className="flex items-center gap-1.5 font-semibold mb-1">
                        <Lightbulb className="h-4 w-4 text-warning" /> פתרון והסבר
                      </div>
                      <Markdown text={q.explanation} />
                    </div>
                  )}
                  {item && (
                    <div className="rounded-xl border border-border p-3 space-y-2">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <Sparkles className="h-4 w-4 text-primary" /> ניתוח הטעות
                      </div>
                      <p>
                        <b>מה השתבש: </b>
                        {item.whatWentWrong}
                      </p>
                      <p>
                        <b>איך להימנע: </b>
                        {item.howToAvoid}
                      </p>
                      {item.similarQuestion && (
                        <details className="rounded-lg bg-subtle p-3">
                          <summary className="cursor-pointer font-medium">שאלה דומה לתרגול</summary>
                          <Markdown text={item.similarQuestion} className="mt-2" />
                          <details className="mt-2">
                            <summary className="cursor-pointer text-xs text-primary">הצגת תשובה</summary>
                            <Markdown text={item.similarAnswer} className="mt-1" />
                          </details>
                        </details>
                      )}
                    </div>
                  )}
                  {!ok && a?.score != null && <MistakeSelect attemptId={attempt.id} questionId={q.id} value={a?.mistakeType ?? null} source={a?.mistakeSource ?? null} />}
                  {a?.response && a.score === null && <SelfGradeInline attemptId={attempt.id} questionId={q.id} />}
                </div>
              </details>
            );
          })}
        </div>
      </section>
    </div>
  );
}

