import { requireUser } from "@/server/auth";
import { AppShell } from "@/components/shell/app-shell";
import { levelFromXp, levelTitle } from "@/lib/domain/gamification";
import { totalXp } from "@/server/services/xp";
import { getStreak } from "@/server/services/stats";
import { syncNotifications, unreadCount } from "@/server/services/notifications";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  await syncNotifications(user).catch((e) => console.error("[notifications]", e));
  const [xp, streak, unread] = await Promise.all([totalXp(user.id), getStreak(user.id, user.prefs.timezone), unreadCount(user.id)]);
  const lv = levelFromXp(xp);
  return (
    <AppShell
      user={{
        name: user.name || "לומד/ת",
        level: lv.level,
        levelTitle: levelTitle(lv.level),
        xpProgress: lv.progress,
        xpCurrent: lv.current,
        xpNeeded: lv.needed,
        streak: streak.current,
        unread,
        theme: user.prefs.theme,
        scroly: user.prefs.scroly,
        browserPush: user.prefs.notifications.browserPush,
      }}
    >
      {children}
    </AppShell>
  );
}
