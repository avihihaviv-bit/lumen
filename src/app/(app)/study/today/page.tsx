import Link from "next/link";
import { ChevronLeft, Clock } from "lucide-react";
import { requireUser } from "@/server/auth";
import { dueSummary, smartAnalysis, upcomingReviews } from "@/server/services/smart";
import { todayTasks } from "@/lib/smart/analysis";
import { SMART_SUBJECTS, methodOf, subjectGradient } from "@/lib/smart/methods";
import { StudyHero } from "@/components/smart/hero";
import { CoachAsk } from "@/components/smart/coach-ask";

export const metadata = { title: "מה כדאי לי ללמוד היום?" };

const KIND = { review: ["⏰", "חזרה מרווחת"], weak: ["💪", "חיזוק נושא חלש"], understand: ["🧠", "הבנה במקום שינון"], try: ["✨", "שיטה חדשה"], start: ["🚀", "להתחלה"] } as const;

export default async function TodayPage() {
  const user = await requireUser();
  const [a, due, upcoming] = await Promise.all([smartAnalysis(user.id, user.prefs.timezone), dueSummary(user.id), upcomingReviews(user.id)]);
  const tasks = todayTasks(a, due);
  const minutes = tasks.reduce((s, t) => s + t.minutes, 0);
  const he = (s: string) => SMART_SUBJECTS.find((x) => x.key === s)?.he ?? s;
  const soon = upcoming.filter((r) => +r.dueAt > Date.now()).slice(0, 8);
  return (
    <div className="space-y-5">
      <StudyHero
        gradient="var(--hero)"
        emoji="📅"
        title="מה כדאי לי ללמוד היום?"
        subtitle={tasks[0]?.kind === "start" ? "עוד אין מספיק תרגולים לתוכנית אישית, אז אלה משימות פתיחה. אחרי כמה תרגולים התוכנית תיבנה מהתוצאות שלך." : "תוכנית אישית שנבנתה מהתוצאות שלך."}
        back={{ href: "/study", label: "לימוד חכם" }}
        chips={[{ label: "משימות", value: tasks.length }, { label: "דקות בערך", value: `⏱️ ${minutes}` }]}
      />
      <ol className="relative space-y-3 before:absolute before:inset-y-4 before:start-[1.6rem] before:w-0.5 before:bg-border">
        {tasks.map((t, i) => (
          <li key={i} className="relative">
            <Link href={t.href} className="card animate-in group flex items-center gap-4 p-4 transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]" style={{ animationDelay: `${i * 70}ms` }}>
              <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-xl shadow-md" style={{ background: subjectGradient(t.subject) }} aria-hidden>
                {KIND[t.kind][0]}
                <span className="absolute -top-1.5 -end-1.5 grid h-5 w-5 place-items-center rounded-full bg-elevated text-[11px] font-bold text-fg shadow-sm">{i + 1}</span>
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-fg-muted">{KIND[t.kind][1]} · {he(t.subject)}</p>
                <p className="font-semibold">{t.title}</p>
                <p className="text-sm text-fg-muted">{t.why}</p>
              </div>
              <span className="flex shrink-0 flex-col items-center gap-1 text-xs text-fg-muted">
                <span className="flex items-center gap-1 rounded-full bg-subtle px-2 py-0.5"><Clock className="h-3 w-3" />{t.minutes}′</span>
                <ChevronLeft className="h-5 w-5 text-primary transition-transform group-hover:-translate-x-1 ltr:rotate-180" />
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {soon.length > 0 && (
        <section className="card p-4">
          <h2 className="mb-2 font-semibold">החזרות הבאות</h2>
          <ul className="space-y-1 text-sm">
            {soon.map((r) => (
              <li key={r.itemKey} className="flex justify-between gap-3">
                <span className="truncate" dir="auto">{r.label}</span>
                <span className="shrink-0 text-fg-muted">{he(r.subject)} · {methodOf(r.subject, r.method)?.he} · {r.dueAt.toLocaleDateString("he-IL", { timeZone: user.prefs.timezone, weekday: "short", day: "numeric", month: "numeric" })}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <CoachAsk />
    </div>
  );
}
