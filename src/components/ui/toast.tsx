"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { CheckCircle2, AlertCircle, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/cn";

type Toast = { id: number; tone: "success" | "error" | "xp" | "info"; title: string; body?: string };
const Ctx = createContext<(t: Omit<Toast, "id">) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((s) => [...s.slice(-3), { ...t, id }]);
    // Longer messages stay long enough to be read.
    setTimeout(() => setToasts((s) => s.filter((x) => x.id !== id)), Math.min(12000, 4500 + (t.title.length + (t.body?.length ?? 0)) * 40));
  }, []);
  // An open dialog covers everything on the page, so the messages go up to the same top layer, after it.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el?.showPopover) return;
    if (el.matches(":popover-open")) el.hidePopover();
    if (toasts.length) el.showPopover();
  }, [toasts]);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div
        ref={box}
        popover="manual"
        className="pointer-events-none fixed inset-x-0 top-auto bottom-[calc(5rem+env(safe-area-inset-bottom))] lg:bottom-6 z-[100] mx-auto my-0 flex w-[min(92vw,380px)] flex-col gap-2 overflow-visible border-0 bg-transparent p-0 text-fg"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              "card pointer-events-auto flex items-start gap-3 px-4 py-3 shadow-[var(--shadow-lg)] animate-pop",
              t.tone === "xp" && "border-primary/40",
            )}
          >
            <span className="mt-0.5">
              {t.tone === "success" && <CheckCircle2 className="h-5 w-5 text-success" />}
              {t.tone === "error" && <AlertCircle className="h-5 w-5 text-danger" />}
              {t.tone === "xp" && <Sparkles className="h-5 w-5 text-primary" />}
              {t.tone === "info" && <AlertCircle className="h-5 w-5 text-accent" />}
            </span>
            <div className="flex-1 min-w-0 break-words">
              <div className="text-sm font-semibold">{t.title}</div>
              {t.body && <div className="text-xs text-fg-muted mt-0.5">{t.body}</div>}
            </div>
            <button type="button" onClick={() => setToasts((s) => s.filter((x) => x.id !== t.id))} aria-label="סגירה" className="text-fg-subtle">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
