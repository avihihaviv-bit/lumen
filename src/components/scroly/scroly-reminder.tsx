"use client";
import { useEffect, useRef, useState } from "react";
import { Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inQuietHours, webAdapter } from "@/lib/scroly/platform";
import type { ScrolySettings } from "@/db/schema";
import { BreakModal } from "./break-modal";

const KEY = "lumen.scroly.last"; // convenience only: when the last reminder fired in this browser

/**
 * Web reminder engine. Runs only while Lumen is open in a tab/PWA — browsers
 * cannot detect other apps (e.g. TikTok) or run timers in the background.
 */
export function ScrolyReminder({ settings, browserPush }: { settings: ScrolySettings; browserPush: boolean }) {
  const [due, setDue] = useState(false);
  const [open, setOpen] = useState(false);
  const last = useRef<number>(Date.now());

  useEffect(() => {
    if (!settings.enabled) return;
    try {
      const v = Number(localStorage.getItem(KEY));
      if (v) last.current = Math.min(v, Date.now());
      else localStorage.setItem(KEY, String(last.current));
    } catch {}
    const tick = () => {
      const now = new Date();
      if (inQuietHours(now, settings.quietStart, settings.quietEnd)) return;
      if (now.getTime() - last.current < settings.intervalMinutes * 60_000) return;
      last.current = now.getTime();
      try {
        localStorage.setItem(KEY, String(last.current));
      } catch {}
      setDue(true);
      if (browserPush && document.visibilityState !== "visible") void webAdapter.notify("זמן להפסקת למידה 📚", "שאלה אחת קצרה במקום עוד כמה דקות גלילה?");
    };
    const i = setInterval(tick, 30_000);
    return () => clearInterval(i);
  }, [settings, browserPush]);

  if (!settings.enabled) return null;
  return (
    <>
      {due && !open && (
        <div className="fixed bottom-20 lg:bottom-6 end-4 z-40 card flex items-center gap-3 p-3 shadow-[var(--shadow-lg)] animate-pop max-w-sm" role="status">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
            <Smartphone className="h-4 w-4" />
          </span>
          <div className="text-sm">
            <div className="font-semibold">זמן להפסקת למידה</div>
            <div className="text-xs text-fg-muted">שאלה אחת, פחות מדקה.</div>
          </div>
          <Button size="sm" onClick={() => setOpen(true)}>
            יאללה
          </Button>
          <button onClick={() => setDue(false)} className="p-1 text-fg-subtle" aria-label="דחייה">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <BreakModal open={open} onClose={() => (setOpen(false), setDue(false))} />
    </>
  );
}
