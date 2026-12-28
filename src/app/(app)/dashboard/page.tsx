import Link from "next/link";
import { eq } from "drizzle-orm";
import * as Icons from "lucide-react";
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  Layers,
  MessageCircle,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Clock,
  ListTodo,
  Compass,
  GraduationCap,
  Smartphone,
} from "lucide-react";
import { requireUser } from "@/server/auth";
import { getDashboard } from "@/server/services/dashboard";
import { Card, CardHeader } from "@/components/ui/card";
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
import { dueSummary, smartAnalysis } from "@/server/services/smart";
import { todayTasks } from "@/lib/smart/analysis";
import { SMART_SUBJECTS, subjectGradient } from "@/lib/smart/methods";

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
  const weekScale = Math.max(d.goalMinutes * 1.25, ...d.week.map((w) => w.minutes));
  const [smart, smartDueRows] = await Promise.all([smartAnalysis(user.id, user.prefs.timezone), dueSummary(user.id)]);
  const smartDue = smartDueRows.reduce((x, r) => x + r.n, 0);
  const smartTask = todayTasks(smart, smartDueRows)[0];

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

      {/* Hero: greeting, next step, daily goal and the key numbers in one place */}
      <section className="hero-gradient relative overflow-hidden rounded-3xl p-6 text-white shadow-[var(--shadow-lg)] animate-fade-in sm:p-8">
        <div className="pointer-events-none absolute -top-24 -end-16 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 start-1/3 h-64 w-64 rounded-full bg-fuchsia-400/20 blur-3xl" />
        <div className="relative grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="min-w-0">
            <p className="text-sm text-white/80">{greeting(user.prefs.timezone)},</p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">{user.name || "לומד/ת"} 👋</h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/85">{d.plan.summary}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {nextItem ? (
                <Link href={nextItem.href} className="inline-flex max-w-full items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#3b2fc9] shadow-md transition-transform hover:-translate-y-0.5 active:scale-95">
                  <Play className="h-4 w-4 shrink-0 fill-current" /> <span className="truncate">המשך ללמוד: {nextItem.title}</span>
                </Link>
              ) : (
                <Link href="/coach" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#3b2fc9] shadow-md transition-transform hover:-translate-y-0.5">
                  <Compass className="h-4 w-4" /> למאמן האישי
                </Link>
              )}
              <Link href="/study/today" className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold backdrop-blur transition-colors hover:bg-white/25">
                <GraduationCap className="h-4 w-4" /> מה ללמוד היום?
              </Link>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
            <div className="flex items-center gap-4 rounded-2xl bg-white/12 p-4 ring-1 ring-white/15 backdrop-blur">
              <div className="text-white">
                <Ring value={goalPct} size={96} stroke={10} track="rgba(255,255,255,0.22)">
                  <div>
                    <div className="text-xl font-extrabold">{goalPct}%</div>
                    <div className="text-[10px] text-white/80">מהיעד</div>
                  </div>
                </Ring>
              </div>
              <div className="space-y-1 text-sm">
                <div className="font-semibold">{goalPct >= 100 ? "🎉 עמדת ביעד!" : "יעד יומי"}</div>
                <div className="tabular-nums text-white/85">{d.todayMinutes} / {d.goalMinutes} דקות</div>
                <div className="text-xs text-white/70">{doneCount}/{d.plan.items.length} משימות בתוכנית</div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:w-64 sm:grid-cols-1 lg:w-auto lg:grid-cols-3 xl:w-56 xl:grid-cols-1">
              <HeroStat icon="🔥" value={d.streak.current} label={d.streak.current === 1 ? "יום ברצף" : "ימים ברצף"} hint={d.streak.graceUsed ? "כולל יום חסד" : `שיא ${d.streak.best}`} />
              <HeroStat icon="⭐" value={`רמה ${d.level.level}`} label={d.level.title} bar={Math.round((d.level.current / Math.max(1, d.level.needed)) * 100)} />
              <HeroStat icon="⏱️" value={formatMinutes(d.weekMinutes)} label="השבוע" />
            </div>
          </div>
        </div>
      </section>

      {/* Quick access, right where you start */}
      <nav aria-label="גישה מהירה" className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
        {[
          { href: "/tutor", icon: MessageCircle, label: t.nav.tutor, g: "linear-gradient(135deg,#6366f1,#8b5cf6)" },
          { href: "/study", icon: GraduationCap, label: "לימוד חכם", g: "linear-gradient(135deg,#10b981,#14b8a6)", badge: smartDue },
          { href: d.dueCards ? "/flashcards/review" : "/flashcards", icon: Layers, label: t.nav.flashcards, g: "linear-gradient(135deg,#f59e0b,#f97316)", badge: d.dueCards },
          { href: "/practice", icon: ClipboardCheck, label: t.nav.practice, g: "linear-gradient(135deg,#ec4899,#f43f5e)" },
          { href: "/subjects", icon: BookOpen, label: t.nav.subjects, g: "linear-gradient(135deg,#0ea5e9,#3b82f6)" },
          { href: "/scroly", icon: Smartphone, label: "Scroll to Learn", g: "linear-gradient(135deg,#a855f7,#d946ef)" },
        ].map((q, i) => (
          <Link key={q.href} href={q.href} className="card group relative flex flex-col items-center gap-2 p-3 text-center transition-all hover:-translate-y-1 hover:shadow-[var(--shadow-md)] animate-in" style={{ animationDelay: `${i * 40}ms` }}>
            <span className="grid h-11 w-11 place-items-center rounded-2xl text-white shadow-md transition-transform group-hover:scale-110" style={{ background: q.g }}>
              <q.icon className="h-5 w-5" />
            </span>
            <span className="text-xs font-semibold leading-tight sm:text-sm">{q.label}</span>
            {!!q.badge && <span className="absolute top-2 end-2 min-w-5 rounded-full bg-danger px-1.5 text-[11px] font-bold leading-5 text-white" aria-label={`${q.badge} מחכים`}>{q.badge}</span>}
          </Link>
        ))}
      </nav>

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
              <>
                <div className="mb-3 flex items-center gap-3">
                  <Progress value={doneCount} max={d.plan.items.length} tone="success" label={`${doneCount} מתוך ${d.plan.items.length} משימות הושלמו`} className="flex-1" />
                  <span className="text-xs tabular-nums text-fg-muted">{doneCount}/{d.plan.items.length}</span>
                </div>
                <PlanList planId={d.plan.id} items={d.plan.items} limit={4} showReasons={false} />
              </>
            ) : (
              <EmptyState
                icon={<BookOpen className="h-6 w-6" />}
                title={d.topicsCount ? "אין משימות דחופות היום" : "עוד אין נושאים ללמוד"}
                description={d.topicsCount ? "זמן מצוין ללמוד משהו חדש או לתרגל לפי בחירה." : "הוסיפו מקצועות ונושאים והמאמן יבנה תוכנית."}
                action={<LinkButton href={d.topicsCount ? "/practice" : "/subjects"}>{d.topicsCount ? "לתרגול" : "הוספת מקצועות"}</LinkButton>}
              />
            )}
          </Card>

          {/* Smart Study at a glance (real results only) */}
          <Card>
            <CardHeader
              title="לימוד חכם"
              subtitle={smart.total ? `${smart.total} תשובות · ${Math.round((smart.correct / smart.total) * 100)}% הצלחה` : "שיטות למידה לכל מקצוע, עם חזרה מרווחת"}
              icon={<GraduationCap className="h-4 w-4" />}
              action={
                <LinkButton href="/study/progress" variant="ghost" size="sm">
                  התקדמות
                </LinkButton>
              }
            />
            {smartTask && (
              <Link href={smartTask.href} className="group mb-4 flex items-center gap-3 rounded-2xl bg-subtle p-3 transition-colors hover:bg-muted">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-lg shadow-sm" style={{ background: subjectGradient(smartTask.subject) }} aria-hidden>🎯</span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-primary">{smartTask.kind === "start" ? "להתחלה" : smartTask.kind === "review" ? "חזרה שהגיע זמנה" : "המומלץ עכשיו"}</p>
                  <p className="truncate text-sm font-semibold">{smartTask.title}</p>
                </div>
                <Icons.ChevronLeft className="h-5 w-5 shrink-0 text-fg-subtle transition-transform group-hover:-translate-x-1 ltr:rotate-180" />
              </Link>
            )}
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {SMART_SUBJECTS.map((s) => {
                const st = smart.subjects.find((x) => x.subject === s.key)!;
                return (
                  <Link key={s.key} href={`/study/${s.key}`} className="rounded-xl border border-border p-2 text-center transition-all hover:-translate-y-0.5 hover:border-primary/40">
                    <span className="text-xl" aria-hidden>{s.emoji}</span>
                    <p className="text-xs font-semibold">{s.he}</p>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-subtle" aria-hidden>
                      <div className="h-full rounded-full" style={{ width: `${st.acc ?? 0}%`, background: subjectGradient(s.key, 90) }} />
                    </div>
                    <p className="mt-1 text-[11px] tabular-nums text-fg-muted">{st.n ? `${st.acc}%` : "—"}</p>
                  </Link>
                );
              })}
            </div>
          </Card>

          <div className="grid gap-6 sm:grid-cols-2">
            <Card>
              <CardHeader title="חזרה מרווחת" icon={<RotateCcw className="h-4 w-4" />} subtitle={d.dueCards ? `${d.dueCards} כרטיסיות מחכות` : "הכל מעודכן"} />
              {d.reviewDue.length ? (
                <ul className="space-y-1.5">
                  {d.reviewDue.map((tp) => (
                    <li key={tp.id} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm odd:bg-subtle">
                      <span className="truncate">{tp.name}</span>
                      <span className="shrink-0 rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-semibold text-warning">
                        {tp.dueCards ? `${tp.dueCards} כרטיסיות` : `זיכרון ${Math.round(tp.retention * 100)}%`}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Calm emoji="🎉" text="אין נושאים שממתינים לחזרה." />
              )}
              {d.dueCards > 0 && (
                <LinkButton href="/flashcards/review" size="sm" className="mt-4 w-full">
                  <RotateCcw className="h-4 w-4" /> התחלת חזרה
                </LinkButton>
              )}
            </Card>
            <Card>
              <CardHeader title="נושאים לחיזוק" icon={<AlertTriangle className="h-4 w-4" />} subtitle={d.weak.length ? "לחיצה פותחת תרגול מותאם" : undefined} />
              {d.weak.length ? (
                <ul className="space-y-3">
                  {d.weak.map((tp) => (
                    <li key={tp.id}>
                      <div className="mb-1 flex justify-between text-sm">
                        <Link href={`/practice/new?topic=${tp.id}&adaptive=1`} className="truncate hover:text-primary">
                          {tp.name}
                        </Link>
                        <span className="text-xs tabular-nums text-fg-muted">{Math.round(tp.understanding)}%</span>
                      </div>
                      <Progress value={tp.understanding} tone={tp.understanding < 35 ? "danger" : "warning"} label={tp.name} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Calm emoji="💪" text="אחרי כמה תרגולים יופיעו כאן נושאים שכדאי לחזק." />
              )}
            </Card>
          </div>

          <Card>
            <CardHeader
              title="זמן למידה השבוע"
              icon={<Clock className="h-4 w-4" />}
              subtitle={d.weekMinutes ? `סה״כ ${formatMinutes(d.weekMinutes)} · ממוצע ${formatMinutes(Math.round(d.weekMinutes / (d.week.findIndex((w) => w.date === d.today) + 1 || 7)))} ליום` : undefined}
            />
            <div className="relative">
              <div className={`flex items-end justify-between gap-2 ${d.weekMinutes ? "h-44" : "h-28"}`} role="img" aria-label={`דקות למידה לפי יום: ${d.week.map((w, i) => `${t.weekdaysShort[i]} ${w.minutes}`).join(", ")}`}>
                {d.week.map((w, i) => {
                  const today = w.date === d.today;
                  const met = w.minutes >= d.goalMinutes;
                  return (
                    <div key={w.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                      <span className="text-[10px] tabular-nums text-fg-subtle">{w.minutes || ""}</span>
                      <div
                        className={`w-full max-w-11 rounded-t-xl transition-all ${w.minutes ? "" : "bg-subtle"}`}
                        style={{ height: `${Math.max(4, (w.minutes / weekScale) * 128)}px`, background: w.minutes ? (met ? "linear-gradient(180deg,#22c55e,#16a34a)" : today ? "var(--hero)" : "color-mix(in srgb, var(--primary) 40%, transparent)") : undefined }}
                        title={`${w.minutes} דקות${met ? " · עמד ביעד" : ""}`}
                      />
                      <span className={`grid h-6 w-6 place-items-center rounded-full text-xs ${today ? "bg-primary font-bold text-primary-fg" : "text-fg-muted"}`}>{t.weekdaysShort[i]}</span>
                    </div>
                  );
                })}
              </div>
              {d.weekMinutes > 0 && (
                <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-success/50" style={{ bottom: `${30 + Math.min(128, (d.goalMinutes / weekScale) * 128)}px` }}>
                  <span className="absolute -top-5 end-0 rounded bg-elevated px-1 text-[10px] font-medium text-success">יעד {d.goalMinutes} ד׳</span>
                </div>
              )}
              {d.weekMinutes === 0 && (
                <div className="absolute inset-0 grid place-items-center pb-8">
                  <div className="rounded-2xl bg-elevated/90 px-4 py-3 text-center shadow-sm backdrop-blur">
                    <p className="text-sm font-semibold">עוד לא נרשם זמן למידה השבוע</p>
                    <p className="text-xs text-fg-muted">הפעילו את טיימר הלמידה, וכל דקה תיספר כאן.</p>
                  </div>
                </div>
              )}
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
                  {d.exams.length ? "ניהול" : "הוספה"}
                </LinkButton>
              }
            />
            {d.exams.length ? (
              <ul className="space-y-3">
                {d.exams.map((e) => {
                  const urgent = e.days <= 3;
                  return (
                    <li key={e.id} className="flex items-center gap-3">
                      <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-center ${urgent ? "bg-danger text-white shadow-md" : ""}`} style={urgent ? undefined : { background: `${colorOf(e.color)}1f`, color: colorOf(e.color) }}>
                        <div>
                          <div className="text-lg font-bold leading-none">{e.days}</div>
                          <div className="text-[9px]">{e.days === 1 ? "יום" : "ימים"}</div>
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{e.title}</div>
                        <div className="text-xs text-fg-muted">
                          {e.subjectName ? `${e.subjectName} · ` : ""}
                          {formatDateHe(e.date, { weekday: "short", day: "numeric", month: "short" })} · {relativeDaysHe(e.days)}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Calm emoji="📅" text="אין מבחנים קרובים. הוסיפו מבחן והמאמן יתחיל להתכונן איתך." />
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
              <Calm emoji="✅" text="אין משימות פתוחות." />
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
                      <span className="grid h-10 w-10 place-items-center rounded-xl text-white shadow-sm" style={{ background: "linear-gradient(135deg,#f59e0b,#f97316)" }}>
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
              <Calm emoji="🏆" text="ההישג הראשון מחכה לך: השלימו מפגש למידה." />
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function HeroStat({ icon, value, label, hint, bar }: { icon: string; value: React.ReactNode; label: string; hint?: string; bar?: number }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-2xl bg-white/12 px-2 py-2 text-center ring-1 sm:flex-row sm:gap-2.5 sm:px-3 sm:text-start lg:flex-col lg:gap-1 lg:text-center xl:flex-row xl:gap-2.5 xl:text-start ring-white/15 backdrop-blur">
      <span className="text-xl" aria-hidden>{icon}</span>
      <div className="w-full min-w-0 flex-1">
        <div className="text-sm font-bold tabular-nums leading-tight" data-stat>{value}</div>
        <div className="text-[11px] leading-tight text-white/75" data-stat>{label}{hint && <span className="hidden sm:inline lg:hidden xl:inline"> · {hint}</span>}</div>
        {bar !== undefined && (
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/20" aria-hidden>
            <div className="h-full rounded-full bg-white" style={{ width: `${bar}%` }} />
          </div>
        )}
      </div>
    </div>
  );
}

/** A small, friendly empty state that doesn't take half the screen. */
function Calm({ emoji, text }: { emoji: string; text: string }) {
  return (
    <p className="flex items-center gap-2.5 rounded-xl bg-subtle px-3 py-3 text-sm text-fg-muted">
      <span className="text-lg" aria-hidden>{emoji}</span>
      {text}
    </p>
  );
}
