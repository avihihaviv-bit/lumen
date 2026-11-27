"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Flame, LogOut, MoreHorizontal, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useI18n } from "@/components/providers/i18n";
import { NAV, MOBILE_TABS } from "./nav-config";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";
import { NotificationsBell } from "./notifications-bell";
import { logoutAction } from "@/server/actions/auth";
import { ScrolyReminder } from "@/components/scroly/scroly-reminder";
import type { ScrolySettings } from "@/db/schema";

export type ShellUser = {
  name: string;
  level: number;
  levelTitle: string;
  xpProgress: number;
  xpCurrent: number;
  xpNeeded: number;
  streak: number;
  unread: number;
  theme: string;
  scroly: ScrolySettings;
  browserPush: boolean;
};

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const { dict } = useI18n();
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <div className="min-h-dvh lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex fixed inset-y-0 start-0 w-64 flex-col border-e border-border bg-elevated/80 backdrop-blur-xl z-30">
        <div className="px-5 py-5">
          <Link href="/dashboard" aria-label={dict.app.name}>
            <Logo />
          </Link>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4 scrollbar-thin" aria-label="ניווט ראשי">
          {NAV.map((g, gi) => (
            <div key={gi} className="mb-4">
              {g.key && <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">{dict.nav[g.key]}</div>}
              {g.items.map((it) => {
                const active = isActive(pathname, it.href);
                return (
                  <Link
                    key={it.href}
                    href={it.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                      active ? "bg-primary-soft text-primary" : "text-fg-muted hover:bg-subtle hover:text-fg",
                    )}
                  >
                    <it.icon className="h-[18px] w-[18px]" />
                    {dict.nav[it.key]}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="border-t border-border p-3">
          <LevelCard user={user} />
        </div>
      </aside>

      <div className="flex-1 lg:ms-64 min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-bg/80 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3 lg:hidden">
            <Link href="/dashboard" aria-label={dict.app.name}>
              <Logo compact />
            </Link>
          </div>
          <div className="hidden lg:block text-sm text-fg-muted">
            שלום, <span className="font-semibold text-fg">{user.name}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Link
              href="/achievements"
              className="flex items-center gap-1.5 rounded-full bg-warning-soft px-3 py-1.5 text-sm font-semibold text-warning"
              title="רצף ימי למידה"
            >
              <Flame className="h-4 w-4" />
              <span className="tabular-nums">{user.streak}</span>
            </Link>
            <Link
              href="/achievements"
              className="flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 text-sm font-semibold text-primary lg:hidden"
            >
              רמה {user.level}
            </Link>
            <NotificationsBell initialUnread={user.unread} />
            <ThemeToggle initial={user.theme} />
            <form action={logoutAction} className="hidden lg:block">
              <button type="submit" className="grid h-9 w-9 place-items-center rounded-lg text-fg-muted hover:bg-subtle" aria-label={dict.common.logout} title={dict.common.logout}>
                <LogOut className="h-[18px] w-[18px]" />
              </button>
            </form>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:pb-12">{children}</main>
      </div>

      <ScrolyReminder settings={user.scroly} browserPush={user.browserPush} />

      {/* Mobile bottom nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-elevated/95 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]" aria-label="ניווט">
        <div className="grid grid-cols-5">
          {MOBILE_TABS.map((it) => {
            const active = isActive(pathname, it.href);
            return (
              <Link key={it.href} href={it.href} className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium", active ? "text-primary" : "text-fg-muted")}>
                <it.icon className="h-5 w-5" />
                {dict.nav[it.key]}
              </Link>
            );
          })}
          <button onClick={() => setMoreOpen(true)} className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-fg-muted" aria-haspopup="dialog">
            <MoreHorizontal className="h-5 w-5" />
            {dict.nav.more}
          </button>
        </div>
      </nav>

      {moreOpen && (
        <div className="lg:hidden fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={dict.nav.more}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setMoreOpen(false)} />
          <div className="absolute bottom-0 inset-x-0 max-h-[80vh] overflow-y-auto rounded-t-3xl bg-elevated p-5 pb-8 animate-fade-in">
            <div className="flex items-center justify-between mb-4">
              <LevelCard user={user} />
              <button onClick={() => setMoreOpen(false)} className="p-2 text-fg-muted" aria-label={dict.common.close}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {NAV.flatMap((g) => g.items).map((it) => (
                <Link
                  key={it.href}
                  href={it.href}
                  onClick={() => setMoreOpen(false)}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-2xl p-3 text-center text-xs font-medium",
                    isActive(pathname, it.href) ? "bg-primary-soft text-primary" : "bg-subtle text-fg",
                  )}
                >
                  <it.icon className="h-5 w-5" />
                  {dict.nav[it.key]}
                </Link>
              ))}
            </div>
            <form action={logoutAction} className="mt-4">
              <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm text-danger hover:bg-danger-soft">
                <LogOut className="h-4 w-4" /> {dict.common.logout}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function LevelCard({ user }: { user: ShellUser }) {
  return (
    <Link href="/achievements" className="flex-1 block rounded-xl p-2.5 hover:bg-subtle">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl hero-gradient text-sm font-bold text-white shadow-sm">{user.level}</span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold truncate">{user.levelTitle}</div>
          <div className="mt-1 h-1.5 rounded-full bg-subtle overflow-hidden">
            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round(user.xpProgress * 100)}%` }} />
          </div>
          <div className="mt-0.5 text-[11px] text-fg-subtle tabular-nums">
            {user.xpCurrent} / {user.xpNeeded} XP
          </div>
        </div>
      </div>
    </Link>
  );
}
