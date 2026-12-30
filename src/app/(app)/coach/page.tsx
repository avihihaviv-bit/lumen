import Link from "next/link";
import { Compass, Lightbulb, MessageCircle, Sparkles, TrendingUp, AlertTriangle, CheckCircle2, Info, ChevronLeft } from "lucide-react";
import { requireUser } from "@/server/auth";
import { getTodayPlan } from "@/server/services/plan";
import { coachAnswers } from "@/server/services/coach";
import { getInsights } from "@/server/services/analytics";
import { aiConfigured } from "@/server/ai";
import { Card, CardHeader } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { PlanList } from "@/components/coach/plan-list";
import { CoachChat } from "@/components/coach/coach-chat";
import { RegenerateButton } from "@/components/coach/regenerate-button";
import { cn } from "@/lib/cn";

export const metadata = { title: "המאמן האישי" };

export default async function CoachPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const user = await requireUser();
  const { welcome } = await searchParams;
  const [plan, coach, insights] = await Promise.all([getTodayPlan(user), coachAnswers(user), getInsights(user)]);
  const used = plan.items.reduce((a, i) => a + i.minutes, 0);
  const groups = { big: plan.items.filter((i) => i.size === "big"), medium: plan.items.filter((i) => i.size === "medium"), small: plan.items.filter((i) => i.size === "small") };

  return (
    <div className="space-y-6">
      <PageHeader title="המאמן האישי" description="תוכנית יומית מותאמת, הסברים להמלצות ותשובות שמבוססות על הנתונים שלך." icon={<Compass className="h-5 w-5" />} actions={<RegenerateButton />} />
      {welcome && (
        <Alert tone="primary" title="ברוכים הבאים! זו התוכנית הראשונה שלך.">
          היא נבנתה לפי המקצועות, המבחנים והזמן שהגדרת. ככל שתתרגל/י יותר — היא תהיה מדויקת יותר.
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="התוכנית להיום" subtitle={plan.budgetMinutes > 0 ? `${used} דקות בתוכנית · ${plan.budgetMinutes} דקות זמינות` : used ? `${used} דקות` : undefined} icon={<Compass className="h-4 w-4" />} />
            <p className="mb-4 rounded-xl bg-subtle px-4 py-3 text-sm leading-relaxed">{plan.summary}</p>
            {plan.items.length ? (
              <PlanList planId={plan.id} items={plan.items} />
            ) : (
              <EmptyState title="אין משימות בתוכנית" description="הוסיפו מקצועות, נושאים ומבחנים — או עדכנו את זמני הלמידה בהגדרות." action={<LinkButton href="/subjects">למקצועות</LinkButton>} />
            )}
          </Card>

          {plan.items.length > 0 && (
            <Card>
              <CardHeader title="מבט 1-3-5" subtitle="משימה מרכזית אחת, עד שלוש בינוניות וחמש קצרות — כמסגרת, לא כחובה" icon={<Sparkles className="h-4 w-4" />} />
              <div className="grid gap-3 sm:grid-cols-3">
                {(
                  [
                    ["big", "1 · מרכזית"],
                    ["medium", "3 · בינוניות"],
                    ["small", "5 · קצרות"],
                  ] as const
                ).map(([k, label]) => (
                  <div key={k} className="rounded-xl bg-subtle/70 p-3">
                    <div className="text-xs font-semibold text-fg-muted mb-2">{label}</div>
                    {groups[k].length ? (
                      <ul className="space-y-1.5">
                        {groups[k].map((i) => (
                          <li key={i.id} className={cn("text-sm", i.done && "line-through text-fg-muted")}>
                            {i.title}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-fg-subtle">—</p>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title="שאלות למאמן" subtitle="תשובות שמחושבות מהנתונים שלך" icon={<Lightbulb className="h-4 w-4" />} />
            <div className="space-y-2">
              {coach.answers.map((a, i) => (
                <details key={a.id} className="group rounded-xl border border-border" open={i === 0}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 font-medium text-sm">
                    {a.question}
                    <ChevronLeft className="h-4 w-4 text-fg-subtle transition-transform group-open:-rotate-90 ltr:rotate-180" />
                  </summary>
                  <div className="border-t border-border px-4 py-3 text-sm space-y-2">
                    <p className="leading-relaxed">{a.answer}</p>
                    {a.evidence.length > 0 && (
                      <ul className="text-xs text-fg-muted space-y-0.5">
                        {a.evidence.map((e) => (
                          <li key={e} className="flex gap-1.5">
                            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" /> {e}
                          </li>
                        ))}
                      </ul>
                    )}
                    {a.href && (
                      <LinkButton href={a.href} size="sm" variant="soft">
                        {a.hrefLabel ?? "פתיחה"}
                      </LinkButton>
                    )}
                  </div>
                </details>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="שיחה עם המאמן" icon={<MessageCircle className="h-4 w-4" />} subtitle={(await aiConfigured()) ? "שאלות חופשיות — המאמן רואה את התוכנית והנתונים" : undefined} />
            {(await aiConfigured()) ? <CoachChat /> : <Alert tone="warning" title="שיחה חופשית דורשת AI">התשובות שלמעלה מחושבות מהנתונים ופועלות גם בלי AI. לשיחה חופשית הוסיפו מפתח AI בהגדרות.</Alert>}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="תובנות" icon={<TrendingUp className="h-4 w-4" />} />
            {insights.length ? (
              <ul className="space-y-3">
                {insights.map((ins) => (
                  <li key={ins.id} className="flex gap-2.5">
                    {ins.tone === "positive" ? <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-success" /> : ins.tone === "warning" ? <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-warning" /> : <Info className="h-4 w-4 shrink-0 mt-0.5 text-accent" />}
                    <div>
                      <div className="text-sm font-medium">{ins.href ? <Link href={ins.href} className="hover:text-primary">{ins.title}</Link> : ins.title}</div>
                      <div className="text-xs text-fg-muted mt-0.5">{ins.detail}</div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-fg-muted">תובנות יופיעו אחרי כמה ימי למידה ותרגול — הן מבוססות רק על הנתונים שלך.</p>
            )}
          </Card>

          <Card>
            <CardHeader title="סדר עדיפויות" subtitle="איך המאמן מדרג את הנושאים" icon={<Compass className="h-4 w-4" />} />
            {coach.ranking.length ? (
              <ol className="space-y-2.5">
                {coach.ranking.map((r, i) => (
                  <li key={r.topic.id} className="flex gap-2.5 text-sm">
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-subtle text-[11px] font-semibold">{i + 1}</span>
                    <div className="min-w-0">
                      <div className="font-medium truncate">{r.topic.name}</div>
                      <div className="text-xs text-fg-muted">{r.reasons.slice(0, 2).join(" · ") || "שמירה על רמה"}</div>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-fg-muted">אין נושאים עדיין.</p>
            )}
          </Card>

          {coach.struggling.length > 0 && (
            <Card>
              <CardHeader title="שינוי גישה" subtitle="בנושאים שבהם יש קושי — המאמן מחליף שיטה" icon={<AlertTriangle className="h-4 w-4" />} />
              <ul className="space-y-3">
                {coach.struggling.map((s) => (
                  <li key={s.id} className="text-sm">
                    <div className="font-medium">{s.name}</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <Badge tone="warning">{s.step}</Badge>
                      <Badge tone="accent">{s.method}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-fg-muted">{s.reason}</p>
                    <Link href={`/tutor?topic=${s.id}&mode=steps`} className="mt-1 inline-block text-xs text-primary">
                      ללמוד עם המורה ←
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
