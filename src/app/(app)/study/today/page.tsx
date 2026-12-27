import Link from "next/link";
import { CalendarCheck, ChevronLeft, Clock } from "lucide-react";
import { requireUser } from "@/server/auth";
import { dueSummary, smartAnalysis, upcomingReviews } from "@/server/services/smart";
import { todayTasks } from "@/lib/smart/analysis";
import { SMART_SUBJECTS, methodOf } from "@/lib/smart/methods";
import { Badge, PageHeader } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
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
      <PageHeader title="מה כדאי לי ללמוד היום?" description={tasks[0]?.kind === "start" ? "עוד אין מספיק תרגולים כדי להתאים תוכנית אישית — אלה משימות פתיחה. אחרי כמה תרגולים התוכנית תיבנה מהתוצאות שלך." : `תוכנית אישית מהתוצאות שלך · כ-${minutes} דקות`} icon={<CalendarCheck className="h-5 w-5" />} actions={<LinkButton href="/study" variant="ghost">לימוד חכם</LinkButton>} />
      <ol className="space-y-3">
        {tasks.map((t, i) => (
          <li key={i}>
            <Link href={t.href} className="card animate-in flex items-center gap-4 p-4 transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]" style={{ animationDelay: `${i * 60}ms` }}>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-subtle text-2xl" aria-hidden>{KIND[t.kind][0]}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">{t.title}</p>
                  <Badge>{KIND[t.kind][1]}</Badge>
                </div>
                <p className="text-sm text-fg-muted">{t.why}</p>
              </div>
              <span className="flex shrink-0 items-center gap-1 text-xs text-fg-muted"><Clock className="h-3.5 w-3.5" />{t.minutes} ד׳</span>
              <ChevronLeft className="h-5 w-5 shrink-0 text-fg-subtle ltr:rotate-180" />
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
