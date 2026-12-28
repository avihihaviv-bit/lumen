"use client";
import { useToast } from "@/components/ui/toast";
import { useOptimistic, useTransition } from "react";
import Link from "next/link";
import { Check, ChevronLeft, Info } from "lucide-react";
import type { PlanItem } from "@/db/schema";
import { cn } from "@/lib/cn";
import { togglePlanItem } from "@/server/actions/plan";
import { Badge } from "@/components/ui/misc";
import { useI18n } from "@/components/providers/i18n";

const SIZE_LABEL = { big: "משימה מרכזית", medium: "בינונית", small: "קצרה" } as const;

export function PlanList({ planId, items, showReasons = true, limit }: { planId: string; items: PlanItem[]; showReasons?: boolean; limit?: number }) {
  const { dict } = useI18n();
  const [optimistic, setOptimistic] = useOptimistic(items, (s, u: { id: string; done: boolean }) => s.map((i) => (i.id === u.id ? { ...i, done: u.done } : i)));
  const [, start] = useTransition();
  const toast = useToast();
  const shown = limit ? optimistic.slice(0, limit) : optimistic;
  const toggle = (it: PlanItem) =>
    start(async () => {
      setOptimistic({ id: it.id, done: !it.done });
      const r = await togglePlanItem({ planId, itemId: it.id, done: !it.done });
      if (!r.ok) toast({ tone: "error", title: r.error });
    });

  return (
    <ul className="space-y-2.5">
      {shown.map((it) => (
        <li key={it.id} className={cn("group rounded-xl border border-border p-3.5 transition-all", it.done ? "bg-subtle/60" : "bg-elevated hover:border-border-strong")}>
          <div className="flex items-start gap-3">
            <button
              onClick={() => toggle(it)}
              aria-label={it.done ? `סימון "${it.title}" כלא הושלם` : `סימון "${it.title}" כהושלם`}
              aria-pressed={!!it.done}
              className={cn(
                "hit mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition-colors",
                it.done ? "border-success bg-success text-white" : "border-border-strong hover:border-primary",
              )}
            >
              {it.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn("font-medium text-sm", it.done && "line-through text-fg-muted")}>{it.title}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-fg-muted">
                <Badge>{it.minutes} דק׳</Badge>
                <Badge tone={it.size === "big" ? "primary" : "neutral"}>{SIZE_LABEL[it.size]}</Badge>
                {it.method !== "general" && <Badge tone="accent">{dict.methods[it.method as keyof typeof dict.methods] ?? it.method}</Badge>}
              </div>
              {showReasons && it.reasons.length > 0 && (
                <p className="mt-2 flex gap-1.5 text-xs text-fg-muted leading-relaxed">
                  <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-fg-subtle" />
                  <span>{it.reasons.join(" · ")}</span>
                </p>
              )}
            </div>
            {!it.done && (
              <Link href={it.href} className="shrink-0 self-center rounded-lg p-1.5 text-fg-subtle hover:bg-primary-soft hover:text-primary" aria-label={`התחלה: ${it.title}`}>
                <ChevronLeft className="h-5 w-5 ltr:rotate-180" />
              </Link>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
