"use client";
import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/ui/toast";
import { toggleTask } from "@/server/actions/schedule";

export function TaskCheck({ id, title, meta, overdue }: { id: string; title: string; meta: string; overdue: boolean }) {
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <li className="flex items-start gap-2.5">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setDone(!done);
            const r = await toggleTask({ id, done: !done });
            if (r.ok) return;
            setDone(done);
            toast({ tone: "error", title: r.error });
          })
        }
        aria-label={`סימון "${title}" כהושלם`}
        aria-pressed={done}
        className={cn(
          "hit mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border-2",
          done ? "border-success bg-success text-white" : "border-border-strong hover:border-primary",
        )}
      >
        {done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
      </button>
      <div className="min-w-0">
        <div className={cn("text-sm", done && "line-through text-fg-muted")}>{title}</div>
        {meta && <div className={cn("text-xs", overdue ? "text-danger" : "text-fg-muted")}>{meta}</div>}
      </div>
    </li>
  );
}
