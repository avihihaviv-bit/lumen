import { and, count, eq, gte, sql } from "drizzle-orm";
import { Smartphone, Coffee, Clock, Info, CheckCircle2, XCircle } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { scrollBreaks, scrollLogs } from "@/db/schema";
import { Card, CardHeader, StatTile } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/misc";
import { addDaysISO, localDateISO } from "@/lib/dates";
import { studyMinutesByDay } from "@/server/services/stats";
import { ScrollLogForm, ScrolySettingsForm, TakeBreakButton } from "@/components/scroly/scroly-client";
import { webAdapter } from "@/lib/scroly/platform";
import { getT } from "@/server/i18n";

export const metadata = { title: "Scroll to Learn" };

export default async function ScrolyPage() {
  const user = await requireUser();
  const t = await getT();
  const tz = user.prefs.timezone;
  const today = localDateISO(new Date(), tz);
  const since = addDaysISO(today, -6);
  const [logs, minutes, breaksByDay] = await Promise.all([
    db.select().from(scrollLogs).where(and(eq(scrollLogs.userId, user.id), gte(scrollLogs.date, since))),
    studyMinutesByDay(user.id, tz, since),
    db
      .select({ d: sql<string>`to_char((${scrollBreaks.createdAt} at time zone ${tz})::date, 'YYYY-MM-DD')`, n: count() })
      .from(scrollBreaks)
      .where(and(eq(scrollBreaks.userId, user.id), eq(scrollBreaks.completed, true), gte(scrollBreaks.createdAt, new Date(addDaysISO(since, -1) + "T00:00:00Z"))))
      .groupBy(sql`1`),
  ]);
  const logMap = new Map(logs.map((l) => [l.date, l.minutes]));
  const bMap = new Map(breaksByDay.map((b) => [b.d, b.n]));
  const breaksToday = { n: bMap.get(today) ?? 0 };
  const days = Array.from({ length: 7 }, (_, i) => addDaysISO(since, i)).map((d) => ({ d, learn: minutes.get(d) ?? 0, scroll: logMap.get(d) ?? null, breaks: bMap.get(d) ?? 0 }));
  const max = Math.max(30, ...days.map((x) => Math.max(x.learn, x.scroll ?? 0)));
  const todayScroll = logMap.get(today) ?? 0;
  const limit = user.prefs.scroly.dailyScrollLimitMinutes;
  const caps = webAdapter.capabilities;

  return (
    <div className="space-y-6">
      <PageHeader title="Scroll to Learn" description="להחליף חלק מהגלילה ברשתות ברגעי למידה קצרים." icon={<Smartphone className="h-5 w-5" />} actions={<TakeBreakButton />} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="הפסקות למידה היום" value={breaksToday.n} icon={<Coffee className="h-5 w-5" />} />
        <StatTile label="למידה היום" value={`${minutes.get(today) ?? 0} דק׳`} icon={<Clock className="h-5 w-5" />} tone="success" />
        <StatTile label="גלילה היום (מדווח)" value={`${todayScroll} דק׳`} hint={limit ? `יעד: עד ${limit} דק׳` : undefined} icon={<Smartphone className="h-5 w-5" />} tone={limit && todayScroll > limit ? "warning" : "accent"} />
        <StatTile label="סטטוס תזכורות" value={user.prefs.scroly.enabled ? `כל ${user.prefs.scroly.intervalMinutes} דק׳` : "כבוי"} icon={<Info className="h-5 w-5" />} tone="primary" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="למידה מול גלילה — 7 ימים" subtitle="דקות למידה (מהמערכת) מול דקות גלילה (דיווח עצמי)" icon={<Clock className="h-4 w-4" />} />
          <div className="space-y-2.5">
            {days.map((x) => (
              <div key={x.d} className="grid grid-cols-[3rem_1fr] items-center gap-2 text-xs">
                <span className="text-fg-muted">{t.weekdaysShort[new Date(x.d + "T12:00:00Z").getUTCDay()]}</span>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <div className="h-2.5 rounded-full bg-[var(--chart-1)]" style={{ width: `${(x.learn / max) * 100}%`, minWidth: x.learn ? 4 : 0 }} />
                    <span className="tabular-nums text-fg-muted">{x.learn} למידה</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-2.5 rounded-full bg-[var(--chart-2)]" style={{ width: `${((x.scroll ?? 0) / max) * 100}%`, minWidth: x.scroll ? 4 : 0 }} />
                    <span className="tabular-nums text-fg-muted">{x.scroll === null ? "לא דווח" : `${x.scroll} גלילה`}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 border-t border-border pt-4">
            <ScrollLogForm today={today} initial={todayScroll} />
          </div>
        </Card>
        <Card>
          <CardHeader title="הגדרות" icon={<Smartphone className="h-4 w-4" />} />
          <ScrolySettingsForm initial={user.prefs.scroly} />
          <p className="mt-3 text-xs text-fg-muted">לקבלת תזכורות כהתראת מערכת כשהלשונית ברקע — הפעילו &quot;התראות דפדפן&quot; בהגדרות. הפסקות למידה מעניקות XP עד 6 פעמים ביום.</p>
        </Card>
      </div>

      <Card>
        <CardHeader title="מה אפשרי בכל פלטפורמה — בשקיפות" icon={<Info className="h-4 w-4" />} />
        <div className="grid gap-4 md:grid-cols-3 text-sm">
          <div className="rounded-xl border border-border p-4">
            <div className="font-semibold mb-2">דפדפן / אפליקציית ווב (הגרסה הנוכחית)</div>
            <ul className="space-y-1.5">
              {(
                [
                  [caps.detectForegroundApp, "זיהוי ש-TikTok פתוח"],
                  [caps.measureAppUsage, "מדידה אוטומטית של זמן גלילה"],
                  [caps.overlay, "חלון מעל אפליקציות אחרות"],
                  [true, "תזכורות בזמן ש-Lumen פתוח"],
                  [true, "התראות דפדפן (באישור שלך)"],
                  [true, "מעקב ידני אחר זמן גלילה"],
                ] as const
              ).map(([ok, label]) => (
                <li key={label} className="flex items-center gap-2">
                  {ok ? <CheckCircle2 className="h-4 w-4 text-success" /> : <XCircle className="h-4 w-4 text-fg-subtle" />} {label}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-border p-4">
            <div className="font-semibold mb-2">Android (אפליקציה נייטיב — מתוכנן)</div>
            <p className="text-fg-muted">UsageStatsManager מאפשר למדוד זמן שימוש לפי אפליקציה, בהרשאת &quot;גישה לנתוני שימוש&quot; שהמשתמש מאשר ידנית בהגדרות. תזכורת תישלח כהתראה רגילה — בלי חלון צף ובלי הרשאות מעבר לנדרש.</p>
          </div>
          <div className="rounded-xl border border-border p-4">
            <div className="font-semibold mb-2">iOS (אפליקציה נייטיב — מתוכנן)</div>
            <p className="text-fg-muted">Screen Time API (FamilyControls + DeviceActivity) מאפשר להגדיר סף זמן לאפליקציות שהמשתמש בוחר ולקבל אירוע כשהוא נחצה. האפליקציה לא רואה אילו אפליקציות נבחרו ולא את נתוני השימוש הגולמיים, ונדרש אישור מיוחד מ-Apple.</p>
          </div>
        </div>
        <Alert tone="primary" title="פרטיות" className="mt-4">
          Lumen לא מבקש הרשאות שאינן נחוצות. בגרסת הווב אין גישה לאפליקציות אחרות בכלל — זמן הגלילה מדווח על ידך.
        </Alert>
      </Card>
    </div>
  );
}
