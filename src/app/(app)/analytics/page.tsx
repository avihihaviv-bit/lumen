import Link from "next/link";
import { LineChart as LineIcon, Clock, Target, Brain, Flame, AlertTriangle, CheckCircle2, Info, GraduationCap } from "lucide-react";
import { requireUser } from "@/server/auth";
import { getAnalytics } from "@/server/services/analytics";
import { Card, CardHeader, StatTile } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader, Progress } from "@/components/ui/misc";
import { BarSeries, LineSeries } from "@/components/analytics/charts";
import { DataTable } from "@/components/analytics/data-table";
import { formatMinutes, formatDateHe, relativeDaysHe } from "@/lib/dates";
import { he } from "@/i18n/he";

export const metadata = { title: "התקדמות" };

export default async function AnalyticsPage() {
  const user = await requireUser();
  const a = await getAnalytics(user);
  const hasActivity = a.totals.minutes30 > 0 || a.totals.answers > 0 || a.totals.reviews > 0;
  const weeklyAcc = a.weekly.map((w) => ({ week: w.week, accuracy: w.accuracy }));
  const weeklyRet = a.weekly.map((w) => ({ week: w.week, retention: w.retention }));
  const mistakeTypes = Object.keys(he.mistakes) as (keyof typeof he.mistakes)[];
  const recentWeeks = a.weekly.slice(-6);
  const maxMistake = Math.max(1, ...recentWeeks.flatMap((w) => mistakeTypes.map((t) => Number((w as Record<string, unknown>)[t] ?? 0))));
  const maxSubject = Math.max(1, ...a.bySubject.map((s) => s.minutes));
  const levelOrder = ["none", "recall", "understand", "apply", "transfer"];

  return (
    <div className="space-y-6">
      <PageHeader title="התקדמות וניתוח" description="כל מספר כאן מחושב מהפעילות שלך בפועל." icon={<LineIcon className="h-5 w-5" />} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="זמן למידה (30 ימים)" value={formatMinutes(a.totals.minutes30)} icon={<Clock className="h-5 w-5" />} tone="accent" />
        <StatTile label="דיוק (12 שבועות)" value={a.totals.accuracy === null ? "—" : `${a.totals.accuracy}%`} hint={`${a.totals.answers} תשובות`} icon={<Target className="h-5 w-5" />} />
        <StatTile label="חזרות על כרטיסיות" value={a.totals.reviews} hint="12 שבועות" icon={<Brain className="h-5 w-5" />} tone="success" />
        <StatTile label="רצף נוכחי" value={a.streak.current} hint={`שיא: ${a.streak.best}`} icon={<Flame className="h-5 w-5" />} tone="warning" />
      </div>

      {!hasActivity ? (
        <div className="card">
          <EmptyState icon={<LineIcon className="h-6 w-6" />} title="עוד אין נתונים" description="אחרי כמה מפגשי למידה, תרגולים וחזרות יופיעו כאן גרפים ותובנות — מבוססים רק על הפעילות שלך." />
        </div>
      ) : (
        <>
          {a.insights.length > 0 && (
            <Card>
              <CardHeader title="תובנות" icon={<Info className="h-4 w-4" />} />
              <ul className="grid gap-3 md:grid-cols-2">
                {a.insights.map((ins) => (
                  <li key={ins.id} className="flex gap-2.5 rounded-xl bg-subtle/50 p-3">
                    {ins.tone === "positive" ? <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-success" /> : ins.tone === "warning" ? <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-warning" /> : <Info className="h-4 w-4 shrink-0 mt-0.5 text-accent" />}
                    <div>
                      <div className="text-sm font-medium">{ins.href ? <Link href={ins.href} className="hover:text-primary">{ins.title}</Link> : ins.title}</div>
                      <div className="text-xs text-fg-muted mt-0.5">{ins.detail}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="דקות למידה ביום" subtitle="30 הימים האחרונים" icon={<Clock className="h-4 w-4" />} />
              <BarSeries data={a.daily} x="date" y="minutes" unit="דק׳" />
              <DataTable caption="דקות למידה ביום" head={["תאריך", "דקות"]} rows={a.daily.filter((d) => d.minutes).map((d) => [formatDateHe(d.date), d.minutes])} />
            </Card>
            <Card>
              <CardHeader title="דקות למידה בשבוע" subtitle="12 השבועות האחרונים" icon={<Clock className="h-4 w-4" />} />
              <BarSeries data={a.weekly} x="week" y="minutes" unit="דק׳" color="var(--chart-2)" />
              <DataTable caption="דקות למידה בשבוע" head={["שבוע מתחיל", "דקות"]} rows={a.weekly.map((w) => [formatDateHe(w.week), w.minutes])} />
            </Card>
            <Card>
              <CardHeader title="דיוק בתרגולים לפי שבוע" subtitle="אחוז תשובות נכונות" icon={<Target className="h-4 w-4" />} />
              <LineSeries data={weeklyAcc} x="week" y="accuracy" unit="%" />
              <DataTable caption="דיוק לפי שבוע" head={["שבוע", "דיוק", "תשובות"]} rows={a.weekly.filter((w) => w.answers).map((w) => [formatDateHe(w.week), `${w.accuracy}%`, w.answers])} />
            </Card>
            <Card>
              <CardHeader title="מגמת ציונים" subtitle="כל הבחנים והמבחנים שהוגשו" icon={<GraduationCap className="h-4 w-4" />} />
              {a.scores.length ? (
                <>
                  <LineSeries data={a.scores.map((x, i) => ({ n: String(i + 1), score: x.score, label: `${formatDateHe(x.date)} · ${x.title}` }))} x="n" y="score" unit="נק׳" color="var(--chart-2)" dateLabels={false} linear labelKey="label" />
                  <DataTable caption="ציונים" head={["תאריך", "בוחן", "ציון"]} rows={a.scores.slice(-30).map((s) => [formatDateHe(s.date), s.title, s.score])} />
                </>
              ) : (
                <p className="text-sm text-fg-muted">עוד אין בחנים שהוגשו.</p>
              )}
            </Card>
            <Card>
              <CardHeader title="שימור כרטיסיות לפי שבוע" subtitle="אחוז הכרטיסיות שנזכרו (קשה/טוב/קל)" icon={<Brain className="h-4 w-4" />} />
              <LineSeries data={weeklyRet} x="week" y="retention" unit="%" />
              <DataTable caption="שימור כרטיסיות" head={["שבוע", "שימור", "חזרות"]} rows={a.weekly.filter((w) => w.reviews).map((w) => [formatDateHe(w.week), `${w.retention}%`, w.reviews])} />
            </Card>
            <Card>
              <CardHeader title="זמן לפי מקצוע" subtitle="מפגשי למידה, בחנים ומבחנים · 30 ימים" icon={<Clock className="h-4 w-4" />} />
              {a.bySubject.some((s) => s.minutes) ? (
                <ul className="space-y-3">
                  {a.bySubject
                    .filter((s) => s.minutes)
                    .sort((x, y) => y.minutes - x.minutes)
                    .map((s, i) => (
                      <li key={`${s.name}-${i}`}>
                        <div className="flex justify-between text-sm mb-1">
                          <span>{s.name}</span>
                          <span className="tabular-nums text-fg-muted">{formatMinutes(s.minutes)}</span>
                        </div>
                        <Progress value={s.minutes} max={maxSubject} label={s.name} />
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="text-sm text-fg-muted">אין מפגשים משויכים למקצוע. השתמשו בטיימר הלמידה ובחרו מקצוע.</p>
              )}
            </Card>
          </div>

          <Card>
            <CardHeader title="מגמת טעויות" subtitle="מספר הטעויות מכל סוג ב-6 השבועות האחרונים — כהה יותר = יותר טעויות" icon={<AlertTriangle className="h-4 w-4" />} />
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="טבלה (אפשר לגלול לצדדים)">
              <table className="w-full text-xs">
                <thead>
                  <tr>
                    <th className="px-2 py-1 text-start font-medium text-fg-muted">סוג</th>
                    {recentWeeks.map((w) => (
                      <th key={w.week} className="px-1 py-1 font-medium text-fg-muted">
                        {formatDateHe(w.week)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {mistakeTypes.map((t) => (
                    <tr key={t}>
                      <td className="px-2 py-1 whitespace-nowrap">{he.mistakes[t]}</td>
                      {recentWeeks.map((w) => {
                        const n = Number((w as Record<string, unknown>)[t] ?? 0);
                        return (
                          <td key={w.week} className="p-0.5">
                            <div
                              className="grid h-8 place-items-center rounded-md text-[11px] tabular-nums"
                              style={{ background: n ? `color-mix(in oklab, var(--chart-1) ${15 + (n / maxMistake) * 70}%, transparent)` : "var(--bg-subtle)", color: n / maxMistake > 0.55 ? "white" : "var(--fg)" }}
                              title={`${he.mistakes[t]}: ${n}`}
                            >
                              {n || ""}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {a.readiness.length > 0 && (
        <Card>
          <CardHeader title="מוכנות למבחנים קרובים" subtitle="ממוצע ההבנה בנושאי המבחן, משוקלל בסיכון השכחה" icon={<GraduationCap className="h-4 w-4" />} />
          <div className="grid gap-4 md:grid-cols-2">
            {a.readiness.map((r) => (
              <div key={r.id} className="rounded-xl border border-border p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold">{r.title}</div>
                    <div className="text-xs text-fg-muted">{relativeDaysHe(r.days)} · {r.topics === 1 ? "נושא אחד" : `${r.topics} נושאים`}</div>
                  </div>
                  <span className="text-2xl font-bold tabular-nums">{r.topics ? `${r.readiness}%` : "—"}</span>
                </div>
                <Progress value={r.readiness} tone={r.readiness >= 75 ? "success" : r.readiness >= 50 ? "primary" : "warning"} className="mt-3" label={`מוכנות ל${r.title}`} />
                {!r.topics && <p className="mt-2 text-xs text-fg-muted">אין נושאים במבחן הזה, ולכן אין הערכה.</p>}
                {r.untested > 0 && <p className="mt-2 text-xs text-warning">{r.untested === 1 ? "נושא אחד עוד לא נבדק" : `${r.untested} נושאים עוד לא נבדקו`}</p>}
                {r.weakest.length > 0 && <p className="mt-1 text-xs text-fg-muted">לחיזוק: {r.weakest.join(", ")}</p>}
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card>
        <CardHeader title="שליטה בנושאים" icon={<Target className="h-4 w-4" />} />
        {a.mastery.length ? (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="טבלה (אפשר לגלול לצדדים)">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-fg-muted">
                  <th className="px-2 py-2 text-start font-medium">נושא</th>
                  <th className="px-2 py-2 text-start font-medium">הבנה</th>
                  <th className="px-2 py-2 text-start font-medium">רמה</th>
                  <th className="px-2 py-2 text-start font-medium">זיכרון משוער</th>
                  <th className="px-2 py-2 text-start font-medium">ניסיונות</th>
                </tr>
              </thead>
              <tbody>
                {[...a.mastery]
                  .sort((x, y) => levelOrder.indexOf(y.level) - levelOrder.indexOf(x.level) || y.understanding - x.understanding)
                  .map((m) => (
                    <tr key={m.id} className="border-t border-border">
                      <td className="px-2 py-2">
                        <div className="font-medium">{m.name}</div>
                        <div className="text-xs text-fg-muted">{m.subject}</div>
                      </td>
                      <td className="px-2 py-2 w-40">
                        <div className="flex items-center gap-2">
                          <Progress value={m.understanding} className="flex-1" label={m.name} />
                          <span className="text-xs tabular-nums w-9">{m.attempts ? `${m.understanding}%` : "—"}</span>
                        </div>
                      </td>
                      <td className="px-2 py-2">
                        <Badge tone={m.level === "none" ? "neutral" : "primary"}>{he.levels[m.level as keyof typeof he.levels]}</Badge>
                      </td>
                      <td className="px-2 py-2 tabular-nums text-xs">{m.attempts ? `${m.retention}%` : "—"}</td>
                      <td className="px-2 py-2 tabular-nums text-xs">{m.attempts}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-fg-muted">הוסיפו מקצועות ונושאים כדי לעקוב אחרי השליטה.</p>
        )}
      </Card>
    </div>
  );
}
