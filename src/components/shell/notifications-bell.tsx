"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { cn } from "@/lib/cn";
import { fetchNotifications, markAllRead, markRead } from "@/server/actions/notifications";
import { useToast } from "@/components/ui/toast";
import { Spinner } from "@/components/ui/spinner";

type N = { id: string; kind: string; title: string; body: string; href: string | null; read: boolean; createdAt: string };

export function NotificationsBell({ initialUnread }: { initialUnread: number }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<N[] | null>(null);
  const [unread, setUnread] = useState(initialUnread);
  const [error, setError] = useState(false);
  const toast = useToast();
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(initialUnread);
  if (seen !== initialUnread) {
    // The server counted again (after a page change or an action).
    setSeen(initialUnread);
    setUnread(initialUnread);
  }

  useEffect(() => {
    if (!open) return;
    setError(false);
    let live = true;
    fetchNotifications({}).then((r) => {
      if (!live) return;
      if (!r.ok) return setError(true);
      setItems(r.data);
      setUnread(r.data.filter((n) => !n.read).length);
    });
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      ref.current?.querySelector("button")?.focus();
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      live = false;
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const readAll = async () => {
    const r = await markAllRead({});
    if (!r.ok) return toast({ tone: "error", title: r.error });
    setUnread(0);
    setItems((s) => s?.map((n) => ({ ...n, read: true })) ?? null);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative grid h-9 w-9 place-items-center rounded-lg text-fg-muted hover:bg-subtle"
        aria-label={`התראות${unread ? ` (${unread} חדשות)` : ""}`}
        aria-expanded={open}
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && <span className="absolute top-1.5 end-1.5 h-2 w-2 rounded-full bg-danger ring-2 ring-bg" />}
      </button>
      {open && (
        <div className="absolute end-0 mt-2 max-sm:fixed max-sm:inset-x-3 max-sm:top-[calc(3.75rem+env(safe-area-inset-top))] sm:w-[360px] card shadow-[var(--shadow-lg)] animate-fade-in overflow-hidden z-50">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <span className="font-semibold text-sm">התראות</span>
            {unread > 0 && (
              <button onClick={readAll} className="flex items-center gap-1 text-xs text-primary">
                <CheckCheck className="h-3.5 w-3.5" /> סימון הכל כנקרא
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto scrollbar-thin">
            {error && !items && <p className="p-6 text-center text-sm text-danger">טעינת ההתראות נכשלה</p>}
            {!items && !error && (
              <div className="grid place-items-center p-8 text-fg-muted">
                <Spinner />
              </div>
            )}
            {items?.length === 0 && <p className="p-8 text-center text-sm text-fg-muted">אין התראות כרגע</p>}
            {items?.map((n) => {
              const cls = cn("block border-b border-border px-4 py-3 last:border-0", !n.read && "bg-primary-soft/40");
              const body = (
                <>
                  <div className="text-sm font-medium">{n.title}</div>
                  {n.body && <div className="text-xs text-fg-muted mt-0.5">{n.body}</div>}
                  <div className="text-[11px] text-fg-subtle mt-1">{new Date(n.createdAt).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" })}</div>
                </>
              );
              return n.href ? (
                <Link
                  key={n.id}
                  href={n.href}
                  onClick={() => {
                    setOpen(false);
                    if (n.read) return;
                    setUnread((u) => Math.max(0, u - 1));
                    void markRead({ id: n.id });
                  }}
                  className={cn(cls, "hover:bg-subtle")}
                >
                  {body}
                </Link>
              ) : (
                <div key={n.id} className={cls}>
                  {body}
                </div>
              );
            })}
          </div>
          <Link href="/settings#notifications" onClick={() => setOpen(false)} className="block border-t border-border px-4 py-2.5 text-center text-xs text-fg-muted hover:bg-subtle">
            הגדרות התראות
          </Link>
        </div>
      )}
    </div>
  );
}
