"use client";
import { NumberInput } from "@/components/ui/number-input";
import { useMemo, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Clock, Download, Palette, Trash2, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Switch, Textarea } from "@/components/ui/form";
import { Card, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/components/providers/i18n";
import { applyTheme } from "@/components/shell/theme-toggle";
import { deleteAccount, setTheme, updatePreferences } from "@/server/actions/prefs";
import type { NotificationPrefs } from "@/db/schema";

type Props = {
  email: string;
  name: string;
  grade: string;
  locale: "he" | "en";
  theme: string;
  timezone: string;
  dailyGoal: number;
  availability: number[];
  goals: string;
  style: string;
  notifications: NotificationPrefs;
};

export function SettingsClient(p: Props) {
  const { dict } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(p.name);
  const [grade, setGrade] = useState(p.grade);
  const [locale, setLocale] = useState(p.locale);
  const [tz, setTz] = useState(p.timezone);
  const [goal, setGoal] = useState(p.dailyGoal);
  const [avail, setAvail] = useState(p.availability);
  const [goals, setGoals] = useState(p.goals);
  const [style, setStyle] = useState(p.style);
  const [n, setN] = useState(p.notifications);
  const [theme, setThemeNow] = useState(p.theme);
  const [deleting, setDeleting] = useState(false);
  const zones = useMemo(() => {
    const all = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
    return [...new Set([p.timezone, "Asia/Jerusalem", ...all])];
  }, [p.timezone]);
  const closeDelete = () => {
    setDelOpen(false);
    setConfirm("");
    setDelErr(null);
  };
  const [saving, setSaving] = useState<string | null>(null);
  const [delOpen, setDelOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [delErr, setDelErr] = useState<string | null>(null);
  // Read on mount only — the server can't know the browser's permission state.
  const [perm, setPerm] = useState<string>("default");
  useEffect(() => setPerm(typeof Notification !== "undefined" ? Notification.permission : "unsupported"), []);

  const save = async (section: string, data: Parameters<typeof updatePreferences>[0]) => {
    setSaving(section);
    const r = await updatePreferences(data);
    setSaving(null);
    if (!r.ok) return toast({ tone: "error", title: Object.values(r.fieldErrors ?? {})[0] ?? r.error });
    toast({ tone: "success", title: dict.common.saved });
    router.refresh();
  };

  const requestPush = async (on: boolean) => {
    if (!on) return setN({ ...n, browserPush: false });
    if (typeof Notification === "undefined") {
      toast({ tone: "error", title: "הדפדפן אינו תומך בהתראות" });
      return;
    }
    const res = await Notification.requestPermission();
    setPerm(res);
    if (res === "granted") {
      setN({ ...n, browserPush: true });
      // Chrome on Android refuses this constructor; the permission itself is what matters.
      try {
        new Notification("Lumen", { body: "התראות הופעלו. תקבלו תזכורות בזמן שהאפליקציה פתוחה.", icon: "/icon.svg" });
      } catch {}
      toast({ tone: "info", title: "ההתראות הופעלו", body: "לחצו על שמירה כדי לשמור את הבחירה." });
    } else toast({ tone: "info", title: "ההרשאה לא ניתנה", body: "אפשר לשנות זאת בהגדרות הדפדפן." });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="פרופיל" icon={<User className="h-4 w-4" />} />
        <div className="space-y-4">
          <Field label="אימייל">
            <Input value={p.email} disabled dir="ltr" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="שם / כינוי">
              <Input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="כיתה">
              <Input value={grade} maxLength={40} onChange={(e) => setGrade(e.target.value)} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="שפת ממשק" hint="אנגלית: תרגום חלקי בשלב זה">
              <Select value={locale} onChange={(e) => setLocale(e.target.value as "he")}>
                <option value="he">עברית</option>
                <option value="en">English</option>
              </Select>
            </Field>
            <Field label="אזור זמן">
              <Select value={tz} onChange={(e) => setTz(e.target.value)} dir="ltr">
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Button onClick={() => save("profile", { name, grade: grade || null, locale, timezone: tz })} loading={saving === "profile"}>
            שמירה
          </Button>
        </div>
      </Card>

      <Card>
        <CardHeader title="מראה" icon={<Palette className="h-4 w-4" />} />
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ["light", "בהיר"],
              ["dark", "כהה"],
              ["system", "לפי המערכת"],
            ] as const
          ).map(([t, l]) => (
            <Button
              key={t}
              variant={theme === t ? "soft" : "outline"}
              aria-pressed={theme === t}
              onClick={async () => {
                const before = theme;
                setThemeNow(t);
                applyTheme(t);
                const r = await setTheme({ theme: t });
                if (!r.ok) {
                  setThemeNow(before);
                  applyTheme(before as typeof t);
                  return toast({ tone: "error", title: r.error });
                }
                router.refresh();
              }}
            >
              {l}
            </Button>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title="זמן למידה ויעדים" subtitle="המאמן לעולם לא יתכנן יותר מהזמן הזה" icon={<Clock className="h-4 w-4" />} />
        <div className="space-y-3">
          {dict.weekdays.map((d, i) => (
            <div key={d} className="flex items-center gap-3">
              <span className="w-14 text-sm">{d}</span>
              <input type="range" min={0} max={240} step={15} value={avail[i]} onChange={(e) => setAvail(avail.map((x, j) => (j === i ? Number(e.target.value) : x)))} className="flex-1 accent-[var(--primary)]" aria-label={`דקות ביום ${d}`} />
              <span className="w-16 text-end text-sm tabular-nums text-fg-muted">{avail[i] ? `${avail[i]} דק׳` : "מנוחה"}</span>
            </div>
          ))}
          <Field label="יעד יומי (דקות)">
            <NumberInput min={5} max={600} value={goal} onChange={setGoal} className="max-w-32" />
          </Field>
          <Field label="יעדי למידה">
            <Textarea value={goals} maxLength={2000} onChange={(e) => setGoals(e.target.value)} />
          </Field>
          <Field label="העדפות למידה">
            <Input value={style} maxLength={500} onChange={(e) => setStyle(e.target.value)} />
          </Field>
          <Button onClick={() => save("study", { availability: avail, dailyGoalMinutes: goal, learningGoals: goals, learningStyle: style })} loading={saving === "study"}>
            שמירה
          </Button>
        </div>
      </Card>

      <Card id="notifications">
        <CardHeader title="התראות" subtitle="מעט ובזמן — לא מציפים" icon={<Bell className="h-4 w-4" />} />
        <div className="divide-y divide-border">
          <Switch checked={n.dailyGoal} onChange={(v) => setN({ ...n, dailyGoal: v })} label="יעד יומי" description="תזכורת אחת אחרי שעת התזכורת אם היעד לא הושג" />
          <Switch checked={n.exams} onChange={(v) => setN({ ...n, exams: v })} label="מבחנים קרובים" description="7, 3 ויום אחד לפני" />
          <Switch checked={n.reviews} onChange={(v) => setN({ ...n, reviews: v })} label="חזרות" description="כשיש 10 כרטיסיות או יותר לחזרה" />
          <Switch checked={n.tasks} onChange={(v) => setN({ ...n, tasks: v })} label="משימות" description="משימות להיום ומשימות באיחור" />
          <Switch checked={n.streak} onChange={(v) => setN({ ...n, streak: v })} label="רצף" description="תזכורת עדינה לשמור על הרצף" />
          <Switch checked={n.achievements} onChange={(v) => setN({ ...n, achievements: v })} label="הישגים" />
          <Switch checked={n.browserPush} onChange={requestPush} label="התראות דפדפן" description={perm === "denied" ? "חסום בדפדפן — יש לאפשר בהגדרות האתר" : perm === "unsupported" ? "לא נתמך בדפדפן זה" : "הצגת תזכורות Scroll to Learn כהתראות מערכת בזמן שהאפליקציה פתוחה"} />
        </div>
        <Field label="שעת תזכורת" className="mt-3">
          <Input type="time" value={n.reminderTime} onChange={(e) => setN({ ...n, reminderTime: e.target.value })} className="max-w-36" />
        </Field>
        <p className="mt-2 text-xs text-fg-muted">התראות בתוך האפליקציה (פעמון) נוצרות לפי הנתונים בפועל, עם הגבלה של עד 3 התראות חדשות בכל פעם.</p>
        <Button className="mt-3" onClick={() => save("notif", { notifications: n })} loading={saving === "notif"}>
          שמירה
        </Button>
      </Card>

      <Card>
        <CardHeader title="הנתונים שלך" icon={<Download className="h-4 w-4" />} />
        <p className="text-sm text-fg-muted mb-4">אפשר להוריד עותק מלא של כל הנתונים (JSON), או למחוק את החשבון וכל המידע לצמיתות.</p>
        <div className="flex flex-wrap gap-2">
          <a href="/api/export" className="inline-flex h-10 items-center gap-2 rounded-xl border border-border-strong px-4 text-sm font-medium hover:bg-subtle">
            <Download className="h-4 w-4" /> ייצוא נתונים
          </a>
          <Button variant="ghost" className="text-danger" onClick={() => setDelOpen(true)}>
            <Trash2 className="h-4 w-4" /> מחיקת חשבון
          </Button>
        </div>
      </Card>

      <Modal
        open={delOpen}
        onClose={closeDelete}
        title="מחיקת חשבון לצמיתות"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={closeDelete}>
              ביטול
            </Button>
            <Button
              variant="danger"
              loading={deleting}
              disabled={!confirm.trim()}
              onClick={async () => {
                setDeleting(true);
                setDelErr(null);
                const r = await deleteAccount({ confirmEmail: confirm });
                setDeleting(false);
                if (!r.ok) return setDelErr(r.error);
                window.location.href = "/";
              }}
            >
              מחיקה
            </Button>
          </>
        }
      >
        <Alert tone="danger" title="כל הנתונים יימחקו ולא יהיה אפשר לשחזר אותם." />
        <Field label="להקליד את האימייל לאישור" className="mt-4" error={delErr ?? undefined}>
          <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} dir="ltr" />
        </Field>
      </Modal>
    </div>
  );
}
