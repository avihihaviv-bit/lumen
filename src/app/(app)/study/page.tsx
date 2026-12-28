import Link from "next/link";
import { BarChart3, CalendarCheck, ChevronLeft } from "lucide-react";
import { requireUser } from "@/server/auth";
import { dueSummary, smartAnalysis } from "@/server/services/smart";
import { getStreak } from "@/server/services/stats";
import { todayTasks } from "@/lib/smart/analysis";
import { SMART_METHODS, SMART_SUBJECTS, subjectGradient } from "@/lib/smart/methods";
import { Ring } from "@/components/ui/misc";
import { MASTER_N, statusOf } from "@/lib/smart/status";
import { HeroLink, StudyHero } from "@/components/smart/hero";
import { cn } from "@/lib/cn";

export const metadata = { title: "לימוד חכם" };

export default async function StudyHub() {
  const user = await requireUser();
  const tz = user.prefs.timezone;
  const [a, due, streak] = await Promise.all([smartAnalysis(user.id, tz), dueSummary(user.id), getStreak(user.id, tz)]);
  const tasks = todayTasks(a, due);
  const dueTotal = due.reduce((s, d) => s + d.n, 0);
  const next = tasks[0];
  return (
    <div className="space-y-6">
      <StudyHero
        gradient="var(--hero)"
        emoji="🎓"
        title="לימוד חכם"
        subtitle="שיטות הלמידה הכי יעילות לכל מקצוע, עם מאמן אישי שעוקב אחרי מה שחזק ומה צריך חיזוק."
        chips={[
          { label: "ימים ברצף", value: `🔥 ${streak.current}` },
          { label: "תרגילים", value: a.total },
          { label: "חזרות מחכות", value: `⏰ ${dueTotal}` },
          ...(a.total ? [{ label: "הצלחה", value: `${Math.round((a.correct / a.total) * 100)}%` }] : []),
        ]}
      >
        <div className="flex flex-wrap gap-2 pt-2">
          <HeroLink href="/study/today" solid><CalendarCheck className="h-4 w-4" /> מה ללמוד היום?</HeroLink>
          <HeroLink href="/study/progress"><BarChart3 className="h-4 w-4" /> ההתקדמות שלי</HeroLink>
        </div>
      </StudyHero>

      {next && (
        <Link href={next.href} className="card group flex items-center gap-4 p-4 transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-2xl text-white shadow-md" style={{ background: subjectGradient(next.subject) }} aria-hidden>🎯</span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-primary">המשימה הבאה שלך{next.kind === "start" ? " · להתחלה" : ""}</p>
            <p className="font-semibold">{next.title}</p>
            <p className="truncate text-sm text-fg-muted">{next.why}</p>
          </div>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-soft text-primary transition-transform group-hover:-translate-x-1 ltr:group-hover:translate-x-1">
            <ChevronLeft className="h-5 w-5 ltr:rotate-180" />
          </span>
        </Link>
      )}

      <section>
        <h2 className="mb-3 text-lg font-bold">בחרו מקצוע</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SMART_SUBJECTS.map((s, i) => {
            const st = a.subjects.find((x) => x.subject === s.key)!;
            const done = st.methods.filter((m) => statusOf(m) === "done").length;
            const pct = Math.round((st.methods.reduce((x, m) => x + Math.min(m.n, MASTER_N), 0) / (MASTER_N * 3)) * 100);
            const dn = due.filter((d) => d.subject === s.key).reduce((x, d) => x + d.n, 0);
            return (
              <Link key={s.key} href={`/study/${s.key}`} className="card animate-in group overflow-hidden transition-all hover:-translate-y-1 hover:shadow-[var(--shadow-lg)]" style={{ animationDelay: `${i * 50}ms` }}>
                <div className="relative flex items-center justify-between overflow-hidden p-5 text-white" style={{ background: subjectGradient(s.key) }}>
                  <span aria-hidden className="pointer-events-none absolute -bottom-5 -left-2 rotate-12 text-7xl opacity-25 transition-transform duration-300 group-hover:scale-110">{s.emoji}</span>
                  <div className="relative">
                    <h3 className="text-2xl font-extrabold">{s.he}</h3>
                    <p className="text-sm text-white/85">{done}/3 שיטות הושלמו</p>
                  </div>
                  <div className="relative text-white">
                    <Ring value={pct} size={64} stroke={7} track="rgba(255,255,255,0.28)">
                      <span className="text-sm font-bold">{pct}%</span>
                    </Ring>
                  </div>
                </div>
                <div className="space-y-2 p-4">
                  <ul className="space-y-1.5">
                    {SMART_METHODS[s.key].map((m) => {
                      const ms = st.methods.find((x) => x.key === m.key)!;
                      const status = statusOf(ms);
                      return (
                        <li key={m.key} className="flex items-center gap-2 text-sm">
                          <span aria-hidden className="w-5 text-center">{m.emoji}</span>
                          <span className="flex-1 truncate">{m.he}</span>
                          <span className={cn("h-2.5 w-2.5 rounded-full", status === "done" ? "bg-success" : status === "doing" ? "bg-primary" : "bg-muted border border-border-strong")} title={status === "done" ? "הושלמה" : status === "doing" ? "בתרגול" : "עוד לא תורגלה"} />
                        </li>
                      );
                    })}
                  </ul>
                  <div className="flex items-center justify-between border-t border-border pt-2 text-xs text-fg-muted">
                    <span>{st.n ? `${st.n} תשובות · ${st.acc}% הצלחה` : "עוד לא התחלת"}</span>
                    {dn > 0 && <span className="rounded-full bg-warning-soft px-2 py-0.5 font-semibold text-warning">⏰ {dn} לחזרה</span>}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-3 text-xs text-fg-muted">
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-success" /> הושלמה</span>
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-primary" /> בתרגול</span>
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full border border-border-strong bg-muted" /> עוד לא תורגלה</span>
        </p>
      </section>
    </div>
  );
}
