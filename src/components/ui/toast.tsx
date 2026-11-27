"use client";
import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertCircle, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/cn";

type Toast = { id: number; tone: "success" | "error" | "xp" | "info"; title: string; body?: string };
const Ctx = createContext<(t: Omit<Toast, "id">) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((s) => [...s.slice(-3), { ...t, id }]);
    setTimeout(() => setToasts((s) => s.filter((x) => x.id !== id)), 4500);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="fixed bottom-20 lg:bottom-6 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 z-[100] flex flex-col gap-2 w-[min(92vw,380px)]" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              "card flex items-start gap-3 px-4 py-3 shadow-[var(--shadow-lg)] animate-pop",
              t.tone === "xp" && "border-primary/40",
            )}
          >
            <span className="mt-0.5">
              {t.tone === "success" && <CheckCircle2 className="h-5 w-5 text-success" />}
              {t.tone === "error" && <AlertCircle className="h-5 w-5 text-danger" />}
              {t.tone === "xp" && <Sparkles className="h-5 w-5 text-primary" />}
              {t.tone === "info" && <AlertCircle className="h-5 w-5 text-accent" />}
            </span>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold">{t.title}</div>
              {t.body && <div className="text-xs text-fg-muted mt-0.5">{t.body}</div>}
            </div>
            <button onClick={() => setToasts((s) => s.filter((x) => x.id !== t.id))} aria-label="סגירה" className="text-fg-subtle">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
