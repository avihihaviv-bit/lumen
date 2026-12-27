"use client";
import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronDown, Dumbbell } from "lucide-react";
import { Badge, Progress } from "@/components/ui/misc";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { SmartMethod } from "@/lib/smart/methods";
import { Rich } from "./shared";
import { MASTER_N, statusOf, type MethodStatus } from "@/lib/smart/status";


/** A method card: name (he/en), what, why, steps, a real example, practice button and real completion status. */
export function MethodCard({ subject, m, s, recommended }: { subject: string; m: SmartMethod; s: MethodStatus; recommended?: string }) {
  const [open, setOpen] = useState(false);
  const st = statusOf(s);
  return (
    <article className={cn("card flex flex-col p-5 transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]", recommended && "ring-2 ring-primary")}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">
            <span aria-hidden className="me-1.5">{m.emoji}</span>
            {m.he}
          </h2>
          <p dir="ltr" className="text-end text-sm text-fg-muted rtl:text-start">{m.en}</p>
        </div>
        {st === "done" ? (
          <Badge tone="success"><CheckCircle2 className="h-3.5 w-3.5" /> הושלמה</Badge>
        ) : st === "doing" ? (
          <Badge tone="primary">בתרגול</Badge>
        ) : (
          <Badge>עוד לא תורגלה</Badge>
        )}
      </div>
      {recommended && <p className="mt-2 rounded-lg bg-primary-soft px-2 py-1 text-xs font-medium text-primary">⭐ מומלצת לך עכשיו: {recommended}</p>}
      <p className="mt-3"><Rich text={m.what} /></p>
      <p className="mt-2 text-sm text-fg-muted"><b>למה זה עובד? </b><Rich text={m.why} /></p>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-3 flex items-center gap-1 self-start text-sm font-medium text-primary">
        <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
        {open ? "הסתר" : "איך עושים את זה + דוגמה"}
      </button>
      {open && (
        <div className="animate-in mt-2 space-y-3 text-sm">
          <ol className="list-decimal space-y-1 ps-5">{m.steps.map((x, i) => <li key={i}><Rich text={x} /></li>)}</ol>
          <div className="rounded-xl bg-subtle p-3">
            <b>דוגמה: {m.example.title}</b>
            {m.example.body.map((x, i) => <p key={i} className="mt-1"><Rich text={x} /></p>)}
          </div>
        </div>
      )}
      <div className="mt-auto space-y-2 pt-4">
        <div className="flex items-center gap-2 text-xs text-fg-muted">
          <div className="flex-1"><Progress value={Math.min(s.n, MASTER_N)} max={MASTER_N} tone={st === "done" ? "success" : "primary"} label={`התקדמות בשיטה: ${Math.min(s.n, MASTER_N)} מתוך ${MASTER_N} תרגולים`} /></div>
          <span className="tabular-nums">{s.n ? `${s.n} תשובות · ${s.acc}%` : "0"}</span>
        </div>
        {s.due > 0 && <p className="text-xs font-medium text-warning">⏰ {s.due} פריטים לחזרה</p>}
        <Link href={`/study/${subject}/${m.key}${s.due ? "?review=1" : ""}`} className={buttonClass("primary", "md", "w-full")}>
          <Dumbbell className="h-4 w-4" /> תרגל את השיטה
        </Link>
      </div>
    </article>
  );
}
