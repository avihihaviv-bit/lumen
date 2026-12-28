import { requireUser } from "@/server/auth";
import { smartAnalysis, upcomingReviews } from "@/server/services/smart";
import { getStreak } from "@/server/services/stats";
import { SMART_SUBJECTS, methodOf, subjectGradient } from "@/lib/smart/methods";
import { StudyHero } from "@/components/smart/hero";
import { Badge, EmptyState, Progress } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { BarSeries, LineSeries } from "@/components/analytics/charts";
import { MASTER_N, statusOf } from "@/lib/smart/status";

export const metadata = { title: "התקדמות — לימוד חכם" };

export default async function ProgressPage() {
  const user = await requireUser();
  const tz = user.prefs.timezone;
  const [a, reviews, streak] = await Promise.all([smartAnalysis(user.id, tz), upcomingReviews(user.id), getStreak(user.id, tz)]);
  const he = (s: string) => SMART_SUBJECTS.find((x) => x.key === s)?.he ?? s;
  const header = <StudyHero gradient="var(--hero)" emoji="📈" title="ההתקדמות שלי" subtitle="כל המספרים כאן מחושבים מהתשובות האמיתיות שלך בתרגולים." back={{ href: "/study", label: "לימוד חכם" }} />;
  if (!a.total)
    return (
      <div className="space-y-5">
        {header}
        <EmptyState title="עוד אין תרגולים" description="אחרי התרגול הראשון יופיעו כאן גרפים של ההתקדמות, נושאים חזקים וחלשים והיסטוריית טעויות." action={<LinkButton href="/study">להתחיל לתרגל</LinkButton>} />
      </div>
    );
  const now = Date.now();
  const due = reviews.filter((r) => +r.dueAt <= now);
  const methodsPracticed = a.subjects.reduce((s, x) => s + x.methods.filter((m) => m.n > 0).length, 0);
  const methodsDone = a.subjects.reduce((s, x) => s + x.methods.filter((m) => statusOf(m) === "done").length, 0);
  return (
    <div className="space-y-5">
      {header}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          ["🔥", "רצף ימי למידה", streak.current, `שיא: ${streak.best}`],
          ["✏️", "תרגילים שנפתרו", a.total, `${a.correct} נכונים`],
          ["🎯", "הצלחה כוללת", `${Math.round((a.correct / a.total) * 100)}%`, "מכל התשובות"],
          ["🧪", "שיטות שתורגלו", `${methodsPracticed}/18`, `${methodsDone} הושלמו`],
          ["⏰", "לחזרה עכשיו", due.length, `${reviews.length} בתזמון`],
        ].map(([e, l, v, sub]) => (
          <div key={String(l)} className="card animate-in flex items-center gap-3 p-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary-soft text-xl" aria-hidden>{e}</span>
            <div className="min-w-0">
              <p className="text-2xl font-extrabold leading-none tabular-nums">{v}</p>
              <p className="mt-1 truncate text-xs font-medium">{l}</p>
              <p className="truncate text-xs text-fg-muted">{sub}</p>
            </div>
          </div>
        ))}
      </section>
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <h2 className="mb-2 font-semibold">תשובות ב-14 הימים האחרונים</h2>
          <BarSeries data={a.days} x="date" y="n" unit="תשובות" />
        </div>
        <div className="card p-4">
          <h2 className="mb-2 font-semibold">אחוז הצלחה לפי יום</h2>
          <LineSeries data={a.days} x="date" y="acc" unit="%" />
        </div>
      </section>
      <section className="card p-4">
        <h2 className="mb-3 font-semibold">התקדמות לפי מקצוע ושיטה</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {a.subjects.map((s) => (
            <div key={s.subject} className="space-y-2 overflow-hidden rounded-2xl border border-border">
              <div className="flex items-center justify-between px-3 py-2 text-white" style={{ background: subjectGradient(s.subject) }}>
                <b>{SMART_SUBJECTS.find((x) => x.key === s.subject)!.emoji} {s.he}</b>
                <span className="text-sm tabular-nums text-white/90">{s.n ? `${s.acc}% · ${s.n}` : "לא תורגל"}</span>
              </div>
              <div className="space-y-2 px-3 pb-3">
              {s.methods.map((m) => (
                <div key={m.key} className="text-sm">
                  <div className="flex justify-between"><span>{m.he}</span><span className="tabular-nums text-fg-muted">{m.n ? `${m.acc}%` : "—"}</span></div>
                  <Progress value={Math.min(m.n, MASTER_N)} max={MASTER_N} tone={statusOf(m) === "done" ? "success" : "primary"} label={`${m.he}: ${m.n} תשובות`} />
                </div>
              ))}
              {s.verdict === "memorizing" && <Badge tone="warning">שינון בלי הבנה?</Badge>}
              {s.verdict === "understands" && <Badge tone="success">הבנה אמיתית</Badge>}
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <h2 className="mb-2 font-semibold">💪 נושאים חזקים</h2>
          {a.strong.length ? <TopicList items={a.strong} he={he} tone="success" /> : <p className="text-sm text-fg-muted">נושא נחשב חזק אחרי 5 תשובות לפחות עם 80% הצלחה.</p>}
        </div>
        <div className="card p-4">
          <h2 className="mb-2 font-semibold">🔧 נושאים לחיזוק</h2>
          {a.weak.length ? <TopicList items={a.weak} he={he} tone="danger" /> : <p className="text-sm text-fg-muted">אין כרגע נושא חלש (פחות מ-60% ב-3 תשובות ומעלה). כל הכבוד!</p>}
        </div>
      </section>
      <section className="card p-4">
        <h2 className="mb-2 font-semibold">הצלחה לפי נושא</h2>
        <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {[...a.topics].sort((x, y) => y.n - x.n).slice(0, 20).map((t) => (
            <li key={t.subject + t.topic} className="text-sm">
              <div className="flex justify-between gap-2"><span className="truncate" dir="auto">{t.topic} <span className="text-fg-muted">· {he(t.subject)}</span></span><span className="tabular-nums">{t.acc}% ({t.n})</span></div>
              <Progress value={t.acc} tone={t.acc >= 80 ? "success" : t.acc >= 60 ? "warning" : "danger"} label={`${t.topic}: ${t.acc}%`} />
            </li>
          ))}
        </ul>
      </section>
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <h2 className="mb-2 font-semibold">היסטוריית טעויות</h2>
          {a.mistakes.length ? (
            <ul className="max-h-96 space-y-2 overflow-y-auto text-sm">
              {a.mistakes.slice(0, 40).map((m, i) => (
                <li key={i} className="rounded-xl bg-subtle p-2.5">
                  <div className="flex justify-between gap-2 text-xs text-fg-muted"><span>{he(m.subject)} · {methodOf(m.subject, m.method)?.he} · {m.topic}</span><span>{m.createdAt.toLocaleDateString("he-IL", { timeZone: tz, day: "numeric", month: "numeric" })}</span></div>
                  <p dir="auto">{m.mistake!.q}</p>
                  <p><span className="text-danger">✗ {m.mistake!.given}</span> · <span className="text-success">✓ {m.mistake!.right}</span></p>
                  {m.mistake!.why && <p className="text-xs text-fg-muted">{m.mistake!.why}</p>}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-fg-muted">אין טעויות עדיין.</p>}
        </div>
        <div className="card p-4">
          <h2 className="mb-2 font-semibold">נושאים לחזרה</h2>
          {reviews.length ? (
            <ul className="max-h-96 space-y-1 overflow-y-auto text-sm">
              {reviews.slice(0, 40).map((r) => {
                const isDue = +r.dueAt <= now;
                return (
                  <li key={r.itemKey} className="flex justify-between gap-2 rounded-lg px-2 py-1 odd:bg-subtle">
                    <span className="truncate" dir="auto">{r.label}</span>
                    <span className={isDue ? "shrink-0 font-medium text-warning" : "shrink-0 text-fg-muted"}>{isDue ? "עכשיו" : r.dueAt.toLocaleDateString("he-IL", { timeZone: tz, day: "numeric", month: "numeric" })} · {r.intervalDays < 1.5 ? "כל יום" : `כל ${Math.round(r.intervalDays)} ימים`}</span>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-fg-muted">עוד אין פריטים בתזמון.</p>}
        </div>
      </section>
    </div>
  );
}

function TopicList({ items, he, tone }: { items: { subject: string; topic: string; acc: number; n: number }[]; he: (s: string) => string; tone: "success" | "danger" }) {
  return (
    <ul className="space-y-1.5 text-sm">
      {items.slice(0, 8).map((t) => (
        <li key={t.subject + t.topic} className="flex items-center justify-between gap-2">
          <span dir="auto">{t.topic} <span className="text-fg-muted">· {he(t.subject)}</span></span>
          <Badge tone={tone}>{t.acc}% · {t.n}</Badge>
        </li>
      ))}
    </ul>
  );
}
