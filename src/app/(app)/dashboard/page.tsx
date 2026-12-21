import Link from "next/link";
import { eq } from "drizzle-orm";
import * as Icons from "lucide-react";
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  Flame,
  Layers,
  MessageCircle,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  Clock,
  ListTodo,
  Compass,
} from "lucide-react";
import { requireUser } from "@/server/auth";
import { getDashboard } from "@/server/services/dashboard";
import { Card, CardHeader, StatTile } from "@/components/ui/card";
import { EmptyState, Progress, Ring } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { PlanList } from "@/components/coach/plan-list";
import { StudyTimer } from "@/components/study/study-timer";
import { formatDateHe, formatMinutes, localMinutesNow, relativeDaysHe } from "@/lib/dates";
import { colorOf } from "@/lib/colors";
import { getT } from "@/server/i18n";
import { db } from "@/db";
import { subjects as subjectsT, topics as topicsT } from "@/db/schema";
import { TaskCheck } from "./task-check";
import { aiConfigured } from "@/server/ai";

export const metadata = { title: "לוח בקרה" };

function greeting(tz: string) {
  const h = Math.floor(localMinutesNow(new Date(), tz) / 60);
  if (h < 5) return "לילה טוב";
  if (h < 12) return "בוקר טוב";
  if (h < 17) return "צהריים טובים";
  if (h < 21) return "ערב טוב";
  return "לילה טוב";
}

export default async function DashboardPage() {
  const user = await requireUser();
  const t = await getT();
  const [d, subjectOpts, topicOpts] = await Promise.all([
    getDashboard(user),
    db.select({ id: subjectsT.id, name: subjectsT.name }).from(subjectsT).where(eq(subjectsT.userId, user.id)),
    db.select({ id: topicsT.id, name: topicsT.name, subjectId: topicsT.subjectId }).from(topicsT).where(eq(topicsT.userId, user.id)),
  ]);
  const goalPct = Math.min(100, Math.round((d.todayMinutes / Math.max(1, d.goalMinutes)) * 100));
  const nextItem = d.plan.items.find((i) => !i.done);
  const doneCount = d.plan.items.filter((i) => i.done).length;
  const maxWeek = Math.max(30, ...d.week.map((w) => w.minutes));

  return (
    <div className="space-y-6">
      {!(await aiConfigured()) && (
        <div className="card flex flex-col sm:flex-row sm:items-center gap-3 border-primary/30 bg-primary-soft/40 p-4">
          <Icons.KeyRound className="h-5 w-5 text-primary shrink-0" />
          <p className="text-sm flex-1">כדי שהמורה, המאמן והמחקר יעבדו — הוסיפו מפתח AI (Gemini, Groq או OpenRouter). לוקח דקה.</p>
          <LinkButton href="/ai-keys" size="sm">
            להוספת מפתח
          </LinkButton>
        </div>
      )}
      {!user.prefs.onboardingCompleted && (
        <div className="card flex flex-col sm:flex-row sm:items-center gap-3 border-primary/30 bg-primary-soft/40 p-4">
          <Sparkles className="h-5 w-5 text-primary shrink-0" />
          <p className="text-sm flex-1">ההגדרה הראשונית לא הושלמה. כמה דקות של הגדרה יאפשרו למאמן לבנות תוכנית מדויקת.</p>
          <LinkButton href="/onboarding" size="sm">
            להשלמת ההגדרה
          </LinkButton>
        </div>
      )}

      {/* Hero */}
      <section className="hero-gradient relative overflow-hidden rounded-3xl p-6 sm:p-8 text-white shadow-[var(--shadow-lg)] animate-fade-in">
        <div className="absolute -top-20 -end-20 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-white/80 text-sm">{greeting(user.prefs.timezone)},</p>
            <h1 className="text-2xl sm:text-3xl font-bold mt-1">{user.name || "לומד/ת"} 👋</h1>
            <p className="mt-3 max-w-xl text-white/85 text-sm leading-relaxed">{d.plan.summary}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {nextItem ? (
                <Link
                  href={nextItem.href}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#3b2fc9] shadow-md hover:bg-white/90"
                >
                  <Play className="h-4 w-4" /> המשך ללמוד: {nextItem.title}
                </Link>
              ) : (
                <Link href="/coach" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#3b2fc9] shadow-md">
                  <Compass className="h-4 w-4" /> למאמן האישי
                </Link>
              )}
            </div>
          </div>
          <div className="flex items-center gap-5 rounded-2xl bg-white/10 p-4 backdrop-blur">
            <div className="text-white">
              <Ring value={goalPct} size={92}>
                <div>
                  <div className="text-lg font-bold">{goalPct}%</div>
                  <div className="text-[10px] text-white/80">מהיעד</div>
                </div>
              </Ring>
            </div>
            <div className="text-sm space-y-1">
              <div className="font-semibold">יעד יומי</div>
              <div className="text-white/85 tabular-nums">
                {d.todayMinutes} / {d.goalMinutes} דקות
              </div>
              <div className="text-white/70 text-xs">
                {doneCount}/{d.plan.items.length} משימות בתוכנית
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="רמה" value={`${d.level.level} · ${d.level.title}`} hint={`${d.level.current}/${d.level.needed} XP לרמה הבאה`} icon={<Trophy className="h-5 w-5" />} />
        <StatTile
          label="רצף ימים"
          value={d.streak.current}
          hint={d.streak.graceUsed ? "כולל יום חסד אחד" : `שיא: ${d.streak.best}`}
          icon={<Flame className="h-5 w-5" />}
          tone="warning"
        />
        <StatTile label="למידה היום" value={formatMinutes(d.todayMinutes)} icon={<Clock className="h-5 w-5" />} tone="accent" />
        <StatTile label="השבוע" value={formatMinutes(d.weekMinutes)} icon={<Target className="h-5 w-5" />} tone="success" />
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader
              title="התוכנית להיום"
              subtitle="נבנתה לפי המבחנים, הזמן הפנוי ורמת ההבנה שלך"
              icon={<Compass className="h-4 w-4" />}
              action={
                <LinkButton href="/coach" variant="ghost" size="sm">
                  לכל התוכנית
                </LinkButton>
              }
            />
            {d.plan.items.length ? (
              <PlanList planId={d.plan.id} items={d.plan.items} limit={4} showReasons={false} />
            ) : (
              <EmptyState
                icon={<BookOpen className="h-6 w-6" />}
                title={d.topicsCount ? "אין משימות דחופות היום" : "עוד אין נושאים ללמוד"}
                description={d.topicsCount ? "זמן מצוין ללמוד משהו חדש או לתרגל לפי בחירה." : "הוסיפו מקצועות ונושאים והמאמן יבנה תוכנית."}
                action={<LinkButton href={d.topicsCount ? "/practice" : "/subjects"}>{d.topicsCount ? "לתרגול" : "הוספת מקצועות"}</LinkButton>}
              />
            )}
          </Card>

          <div className="grid gap-6 sm:grid-cols-2">
            <Card>
              <CardHeader title="חזרה מרווחת" icon={<RotateCcw className="h-4 w-4" />} subtitle={`${d.dueCards} כרטיסיות לחזרה`} />
              {d.reviewDue.length ? (
                <ul className="space-y-2">
                  {d.reviewDue.map((tp) => (
                    <li key={tp.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate">{tp.name}</span>
                      <span className="text-xs text-fg-muted shrink-0">
                        {tp.dueCards ? `${tp.dueCards} כרטיסיות` : `זיכרון ${Math.round(tp.retention * 100)}%`}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-fg-muted">אין נושאים שממתינים לחזרה. 🎉</p>
              )}
              {d.dueCards > 0 && (
                <LinkButton href="/flashcards/review" size="sm" className="mt-4 w-full">
                  התחלת חזרה
                </LinkButton>
              )}
            </Card>
            <Card>
              <CardHeader title="נושאים שדורשים תשומת לב" icon={<AlertTriangle className="h-4 w-4" />} />
              {d.weak.length ? (
                <ul className="space-y-3">
                  {d.weak.map((tp) => (
                    <li key={tp.id}>
                      <div className="flex justify-between text-sm mb-1">
                        <Link href={`/practice/new?topic=${tp.id}&adaptive=1`} className="truncate hover:text-primary">
                          {tp.name}
                        </Link>
                        <span className="text-xs text-fg-muted tabular-nums">{Math.round(tp.understanding)}%</span>
                      </div>
                      <Progress value={tp.understanding} tone={tp.understanding < 35 ? "danger" : "warning"} label={tp.name} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-fg-muted">אחרי כמה תרגולים יופיעו כאן נושאים שכדאי לחזק.</p>
              )}
            </Card>
          </div>

          <Card>
            <CardHeader title="זמן למידה השבוע" icon={<Clock className="h-4 w-4" />} subtitle={`סה״כ ${formatMinutes(d.weekMinutes)}`} />
            <div className="flex items-end justify-between gap-2 h-40" role="img" aria-label="דקות למידה לפי יום בשבוע">
              {d.week.map((w, i) => (
                <div key={w.date} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="text-[10px] text-fg-subtle tabular-nums">{w.minutes || ""}</span>
                  <div
                    className={`w-full max-w-10 rounded-t-lg transition-all ${w.date === d.today ? "bg-primary" : "bg-primary/35"}`}
                    style={{ height: `${Math.max(3, (w.minutes / maxWeek) * 100)}px` }}
                  />
                  <span className={`text-xs ${w.date === d.today ? "font-semibold" : "text-fg-muted"}`}>{t.weekdaysShort[i]}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="מבחנים קרובים"
              icon={<CalendarClock className="h-4 w-4" />}
              action={
                <LinkButton href="/schedule?tab=exams" variant="ghost" size="sm">
                  ניהול
                </LinkButton>
              }
            />
            {d.exams.length ? (
              <ul className="space-y-3">
                {d.exams.map((e) => (
                  <li key={e.id} className="flex items-center gap-3">
                    <div
                      className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-center"
                      style={{ background: `${colorOf(e.color)}1f`, color: colorOf(e.color) }}
                    >
                      <div>
                        <div className="text-lg font-bold leading-none">{e.days}</div>
                        <div className="text-[9px]">ימים</div>
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{e.title}</div>
                      <div className="text-xs text-fg-muted">
                        {e.subjectName ? `${e.subjectName} · ` : ""}
                        {formatDateHe(e.date, { weekday: "short", day: "numeric", month: "short" })} · {relativeDaysHe(e.days)}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                className="py-4"
                title="אין מבחנים קרובים"
                description="הוסיפו מבחן והמאמן יתחיל להתכונן איתך."
                action={
                  <LinkButton href="/schedule?tab=exams" size="sm" variant="soft">
                    הוספת מבחן
                  </LinkButton>
                }
              />
            )}
          </Card>

          <StudyTimer subjects={subjectOpts} topics={topicOpts} />

          <Card>
            <CardHeader
              title="משימות פתוחות"
              icon={<ListTodo className="h-4 w-4" />}
              action={
                <LinkButton href="/schedule?tab=tasks" variant="ghost" size="sm">
                  הכל
                </LinkButton>
              }
            />
            {d.tasks.length ? (
              <ul className="space-y-2">
                {d.tasks.map((task) => (
                  <TaskCheck
                    key={task.id}
                    id={task.id}
                    title={task.title}
                    meta={[task.subjectName, task.days !== null ? relativeDaysHe(task.days) : null].filter(Boolean).join(" · ")}
                    overdue={task.days !== null && task.days < 0}
                  />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-fg-muted">אין משימות פתוחות.</p>
            )}
          </Card>

          <Card>
            <CardHeader
              title="הישגים אחרונים"
              icon={<Trophy className="h-4 w-4" />}
              action={
                <LinkButton href="/achievements" variant="ghost" size="sm">
                  הכל
                </LinkButton>
              }
            />
            {d.achievements.length ? (
              <ul className="space-y-2.5">
                {d.achievements.map((a) => {
                  const Icon = (Icons as unknown as Record<string, Icons.LucideIcon>)[a.icon] ?? Trophy;
                  return (
                    <li key={a.key} className="flex items-center gap-3">
                      <span className="grid h-9 w-9 place-items-center rounded-xl bg-warning-soft text-warning">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <div className="text-sm font-medium">{a.title}</div>
                        <div className="text-xs text-fg-muted">{a.description}</div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-fg-muted">ההישג הראשון מחכה לך — השלימו מפגש למידה.</p>
            )}
          </Card>
        </div>
      </div>

      {/* Quick access */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { href: "/subjects", icon: BookOpen, label: t.nav.subjects },
          { href: "/flashcards", icon: Layers, label: t.nav.flashcards },
          { href: "/practice", icon: ClipboardCheck, label: t.nav.practice },
          { href: "/tutor", icon: MessageCircle, label: t.nav.tutor },
        ].map((q) => (
          <Link key={q.href} href={q.href} className="card flex items-center gap-3 p-4 transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-soft text-primary">
              <q.icon className="h-5 w-5" />
            </span>
            <span className="font-medium text-sm">{q.label}</span>
          </Link>
        ))}
      </section>
    </div>
  );
}
