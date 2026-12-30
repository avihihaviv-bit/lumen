import * as Icons from "lucide-react";
import { Trophy, Sparkles, Target, Lock } from "lucide-react";
import { desc, eq } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { userAchievements, xpTransactions } from "@/db/schema";
import { evaluateAchievements, evaluateWeeklyChallenges, totalXp } from "@/server/services/xp";
import { getStatsSnapshot } from "@/server/services/stats";
import { ACHIEVEMENTS, WEEKLY_CHALLENGES, XP_RULES, levelFromXp, levelTitle } from "@/lib/domain/gamification";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge, PageHeader, Progress } from "@/components/ui/misc";
import { cn } from "@/lib/cn";

export const metadata = { title: "הישגים" };

const REASON: Record<string, string> = {
  study: "מפגש למידה",
  card_review: "חזרה על כרטיסייה",
  correct_answer: "תשובה נכונה",
  quiz_completed: "השלמת בוחן",
  score_improved: "שיפור בציון",
  mastery_apply: "רמת יישום בנושא",
  mastery_transfer: "פתרון בעיות חדשות",
  daily_goal: "עמידה ביעד היומי",
  method_session: "שיטת למידה",
  achievement: "הישג",
  weekly_challenge: "אתגר שבועי",
  learning_break: "הפסקת למידה",
  research: "מחקר",
  trick_learned: "טריק חדש",
  capture: "סיכום חדש",
  lesson: "מצגת או מבחן",
  placement: "בדיקת רמה",
  notebook: "כתיבה במחברת",
};

export default async function AchievementsPage() {
  const user = await requireUser();
  await evaluateAchievements(user.id, user.prefs.timezone);
  const [xp, unlocked, stats, weekly, history] = await Promise.all([
    totalXp(user.id),
    db.select().from(userAchievements).where(eq(userAchievements.userId, user.id)),
    getStatsSnapshot(user.id, user.prefs.timezone),
    evaluateWeeklyChallenges(user.id, user.prefs.timezone),
    db.select().from(xpTransactions).where(eq(xpTransactions.userId, user.id)).orderBy(desc(xpTransactions.createdAt)).limit(15),
  ]);
  const lv = levelFromXp(xp);
  const got = new Map(unlocked.map((u) => [u.key, u.unlockedAt]));
  return (
    <div className="space-y-6">
      <PageHeader title="הישגים ו-XP" description="XP ניתן רק על למידה אמיתית — לא על לחיצות." icon={<Trophy className="h-5 w-5" />} />
      <section className="hero-gradient rounded-3xl p-6 text-white shadow-[var(--shadow-lg)] flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="grid h-20 w-20 place-items-center rounded-2xl bg-white/15 text-3xl font-bold">{lv.level}</div>
        <div className="flex-1">
          <div className="text-white/80 text-sm">רמה {lv.level}</div>
          <div className="text-2xl font-bold">{levelTitle(lv.level)}</div>
          <div className="mt-3 h-2.5 rounded-full bg-white/20 overflow-hidden">
            <div className="h-full rounded-full bg-white" style={{ width: `${Math.round(lv.progress * 100)}%` }} />
          </div>
          <div className="mt-1 text-xs text-white/80 tabular-nums">
            {lv.current} / {lv.needed} XP לרמה {lv.level + 1} · סה״כ {xp} XP
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="אתגרים שבועיים" subtitle={`+${XP_RULES.weeklyChallenge} XP לכל אתגר · מתאפס ביום ראשון`} icon={<Target className="h-4 w-4" />} />
          <div className="grid gap-3 sm:grid-cols-2">
            {WEEKLY_CHALLENGES.map((c) => {
              const v = c.value(weekly.stats);
              const done = v >= c.target;
              return (
                <div key={c.key} className={cn("rounded-xl border p-4", done ? "border-success/40 bg-success-soft/40" : "border-border")}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium">{c.title}</span>
                    {done && <Badge tone="success">הושלם</Badge>}
                  </div>
                  <Progress value={v} max={c.target} tone={done ? "success" : "primary"} className="mt-3" label={c.title} />
                  <div className="mt-1 text-xs text-fg-muted tabular-nums">
                    {Math.min(v, c.target)} / {c.target} {c.unit}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
        <Card>
          <CardHeader title="XP אחרון" icon={<Sparkles className="h-4 w-4" />} />
          {history.length ? (
            <ul className="space-y-2 text-sm">
              {history.map((h) => (
                <li key={h.id} className="flex justify-between gap-2">
                  <span className="text-fg-muted truncate">{REASON[h.reason] ?? h.reason}</span>
                  <span className="font-semibold text-primary tabular-nums">+{h.amount}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fg-muted">ה-XP הראשון מחכה במפגש הלמידה הבא.</p>
          )}
        </Card>
      </div>

      <section>
        <h2 className="mb-3 font-semibold">
          הישגים · {got.size}/{ACHIEVEMENTS.length}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ACHIEVEMENTS.map((a) => {
            const Icon = (Icons as unknown as Record<string, Icons.LucideIcon>)[a.icon] ?? Trophy;
            const unlockedAt = got.get(a.key);
            const p = Math.min(a.target, a.progress(stats));
            return (
              <div key={a.key} className={cn("card p-4", !unlockedAt && "bg-subtle/40")}>
                <div className="flex items-center gap-3">
                  <span className={cn("grid h-11 w-11 place-items-center rounded-xl", unlockedAt ? "bg-warning-soft text-warning" : "bg-subtle text-fg-subtle")}>
                    {unlockedAt ? <Icon className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-sm">{a.title}</div>
                    <div className="text-xs text-fg-muted">{a.description}</div>
                  </div>
                </div>
                {unlockedAt ? (
                  <p className="mt-3 text-[11px] text-fg-subtle">נפתח ב-{unlockedAt.toLocaleDateString("he-IL", { timeZone: user.prefs.timezone })}</p>
                ) : (
                  <>
                    <Progress value={p} max={a.target} className="mt-3" label={a.title} />
                    <p className="mt-1 text-[11px] text-fg-subtle tabular-nums">
                      {p} / {a.target}
                    </p>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>
      <p className="text-xs text-fg-muted">
        על רצף: יום אחד שמפספסים בכל שבוע נסלח אוטומטית — כדי שיום חופש לא ימחק את כל ההתקדמות.
      </p>
    </div>
  );
}
