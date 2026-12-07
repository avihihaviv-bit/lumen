import { and, eq, isNotNull, sql } from "drizzle-orm";
import { GraduationCap, Calculator, BookText, Info } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { attemptAnswers, quizAttempts, quizQuestions, quizzes } from "@/db/schema";
import { Alert, Badge, PageHeader, Progress } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { SatStart } from "@/components/academies/start-buttons";
import { SAT_DOMAINS, satBank, type SatDomain } from "@/content/sat";
import { aiConfigured } from "@/server/ai";

export const metadata = { title: "SAT Academy" };

export default async function SatPage() {
  const user = await requireUser();
  const rows = await db
    .select({ label: quizQuestions.topicLabel, n: sql<number>`count(*)::int`, ok: sql<number>`sum(case when coalesce(${attemptAnswers.score},0) >= 0.6 then 1 else 0 end)::int` })
    .from(attemptAnswers)
    .innerJoin(quizQuestions, eq(quizQuestions.id, attemptAnswers.questionId))
    .innerJoin(quizzes, eq(quizzes.id, quizQuestions.quizId))
    .innerJoin(quizAttempts, eq(quizAttempts.id, attemptAnswers.attemptId))
    .where(and(eq(attemptAnswers.userId, user.id), eq(quizzes.track, "sat"), isNotNull(quizAttempts.submittedAt)))
    .groupBy(quizQuestions.topicLabel);
  const stats = new Map(rows.map((r) => [r.label, r]));
  const ai = (await aiConfigured());
  const domains = Object.entries(SAT_DOMAINS) as [SatDomain, (typeof SAT_DOMAINS)[SatDomain]][];
  const withAcc = domains.map(([k, d]) => {
    const s = stats.get(d.he);
    return { k, d, n: s?.n ?? 0, acc: s && s.n ? Math.round((s.ok / s.n) * 100) : null, bank: satBank.filter((q) => q.domain === k).length };
  });
  const plan = [...withAcc].sort((a, b) => (a.acc ?? -1) - (b.acc ?? -1)).slice(0, 3);

  return (
    <div className="space-y-6">
      <PageHeader title="SAT Academy" description="תרגול בסגנון ה-SAT הדיגיטלי לפי ארבעת התחומים בכל חלק." icon={<GraduationCap className="h-5 w-5" />} />
      <Alert tone="primary" title="על השאלות">
        השאלות במאגר נכתבו במיוחד עבור Lumen בסגנון ה-SAT — הן אינן שאלות רשמיות של College Board. לתרגול עם מבחנים רשמיים מומלץ להשתמש באפליקציית Bluebook ובאתר Khan Academy (שותף רשמי).
      </Alert>

      <Card>
        <CardHeader title="תוכנית לימוד אישית" subtitle="מבוססת על הדיוק שלך בכל תחום" icon={<Info className="h-4 w-4" />} />
        <ol className="space-y-3">
          {plan.map((p, i) => (
            <li key={p.k} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-primary-soft text-sm font-semibold text-primary">{i + 1}</span>
                <div>
                  <div className="text-sm font-medium">{p.d.he} · {p.d.name}</div>
                  <div className="text-xs text-fg-muted">{p.acc === null ? "עוד לא תורגל — מתחילים במדידה" : `דיוק ${p.acc}% (${p.n} שאלות) — ${p.acc < 60 ? "תחום לחיזוק" : p.acc < 80 ? "קרוב לשליטה" : "שמירה על רמה"}`}</div>
                </div>
              </div>
              <SatStart domain={p.k} label="תרגול" aiReady={ai} />
            </li>
          ))}
        </ol>
      </Card>

      {(["math", "rw"] as const).map((section) => (
        <section key={section}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              {section === "math" ? <Calculator className="h-5 w-5" /> : <BookText className="h-5 w-5" />}
              {section === "math" ? "SAT Math" : "SAT Reading & Writing"}
            </h2>
            <SatStart section={section} mode="module" label="סימולציית מודול מתוזמנת" aiReady={ai} variant="primary" />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {withAcc
              .filter((x) => x.d.section === section)
              .map(({ k, d, n, acc, bank }) => (
                <div key={k} className="card p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold">{d.name}</h3>
                      <p className="text-xs text-fg-muted">{d.he}</p>
                    </div>
                    <Badge>{bank} שאלות במאגר</Badge>
                  </div>
                  <p className="mt-2 text-sm text-fg-muted">{d.desc}</p>
                  <div className="mt-4">
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-fg-muted">דיוק</span>
                      <span className="tabular-nums">{acc === null ? "—" : `${acc}% · ${n} שאלות`}</span>
                    </div>
                    <Progress value={acc ?? 0} tone={acc === null ? "primary" : acc >= 80 ? "success" : acc >= 60 ? "primary" : "warning"} label={d.name} />
                  </div>
                  <div className="mt-4">
                    <SatStart domain={k} label="תרגול בתחום" aiReady={ai} />
                  </div>
                </div>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}
