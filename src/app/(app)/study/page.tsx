import Link from "next/link";
import { BarChart3, CalendarCheck, ChevronLeft, GraduationCap } from "lucide-react";
import { requireUser } from "@/server/auth";
import { dueSummary, smartAnalysis } from "@/server/services/smart";
import { getStreak } from "@/server/services/stats";
import { todayTasks } from "@/lib/smart/analysis";
import { SMART_METHODS, SMART_SUBJECTS } from "@/lib/smart/methods";
import { Badge, PageHeader, Progress } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { MASTER_N, statusOf } from "@/lib/smart/status";

export const metadata = { title: "לימוד חכם" };

export default async function StudyHub() {
  const user = await requireUser();
  const tz = user.prefs.timezone;
  const [a, due, streak] = await Promise.all([smartAnalysis(user.id, tz), dueSummary(user.id), getStreak(user.id, tz)]);
  const tasks = todayTasks(a, due);
  const dueTotal = due.reduce((s, d) => s + d.n, 0);
  return (
    <div className="space-y-6">
      <PageHeader
        title="לימוד חכם"
        description="שיטות הלמידה הכי יעילות לכל מקצוע — עם מאמן אישי שעוקב אחרי מה שחזק ומה צריך חיזוק."
        icon={<GraduationCap className="h-5 w-5" />}
        actions={
          <div className="flex gap-2">
            <LinkButton href="/study/today" variant="primary"><CalendarCheck className="h-4 w-4" /> מה ללמוד היום?</LinkButton>
            <LinkButton href="/study/progress" variant="outline"><BarChart3 className="h-4 w-4" /> התקדמות</LinkButton>
          </div>
        }
      />
      <section className="grid gap-3 sm:grid-cols-3">
        <div className="card p-4"><p className="text-sm text-fg-muted">רצף ימי למידה</p><p className="text-2xl font-bold">🔥 {streak.current}</p></div>
        <div className="card p-4"><p className="text-sm text-fg-muted">תרגילים שנפתרו</p><p className="text-2xl font-bold tabular-nums">{a.total}</p></div>
        <Link href="/study/today" className="card p-4 transition-colors hover:bg-subtle"><p className="text-sm text-fg-muted">חזרות שהגיע זמנן</p><p className="text-2xl font-bold tabular-nums">⏰ {dueTotal}</p></Link>
      </section>
      {tasks[0] && (
        <Link href={tasks[0].href} className="card flex items-center gap-4 border-primary/40 bg-primary-soft p-4 transition-transform hover:-translate-y-0.5">
          <span className="text-3xl" aria-hidden>🎯</span>
          <div className="flex-1">
            <p className="text-xs font-medium text-primary">המשימה הבאה שלך{tasks[0].kind === "start" ? " (להתחלה)" : ""}</p>
            <p className="font-semibold">{tasks[0].title}</p>
            <p className="text-sm text-fg-muted">{tasks[0].why}</p>
          </div>
          <ChevronLeft className="h-5 w-5 text-primary ltr:rotate-180" />
        </Link>
      )}
      <section>
        <h2 className="mb-3 text-lg font-semibold">בחרו מקצוע</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SMART_SUBJECTS.map((s) => {
            const st = a.subjects.find((x) => x.subject === s.key)!;
            const done = st.methods.filter((m) => statusOf(m) === "done").length;
            const dn = due.filter((d) => d.subject === s.key).reduce((x, d) => x + d.n, 0);
            return (
              <Link key={s.key} href={`/study/${s.key}`} className="card group overflow-hidden transition-all hover:-translate-y-1 hover:shadow-[var(--shadow-md)]">
                <div className="h-2" style={{ background: s.color }} />
                <div className="space-y-3 p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xl font-bold"><span aria-hidden className="me-2">{s.emoji}</span>{s.he}</h3>
                    {dn > 0 && <Badge tone="warning">⏰ {dn}</Badge>}
                  </div>
                  <p className="text-sm text-fg-muted">{SMART_METHODS[s.key].map((m) => m.he).join(" · ")}</p>
                  <Progress value={st.methods.reduce((x, m) => x + Math.min(m.n, MASTER_N), 0)} max={MASTER_N * 3} tone="success" label={`${done} מתוך 3 שיטות הושלמו`} />
                  <p className="text-xs text-fg-muted">{done}/3 שיטות הושלמו{st.n ? ` · ${st.n} תשובות · ${st.acc}% הצלחה` : ""}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
