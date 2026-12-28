"use client";
import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronDown, Dumbbell, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";
import type { SmartMethod } from "@/lib/smart/methods";
import { MASTER_N, statusOf, type MethodStatus } from "@/lib/smart/status";
import { Rich } from "./shared";

/** Numbered steps, shared by the method card and the trainer page. */
export function Steps({ steps, gradient }: { steps: string[]; gradient: string }) {
  return (
    <ol className="space-y-2">
      {steps.map((x, i) => (
        <li key={i} className="flex gap-3">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-white" style={{ background: gradient }}>{i + 1}</span>
          <span className="pt-0.5"><Rich text={x} /></span>
        </li>
      ))}
    </ol>
  );
}

/** A method card: name (he/en), what, why, steps, a real example, practice button and real completion status. */
export function MethodCard({ subject, m, s, gradient, recommended, index = 0 }: { subject: string; m: SmartMethod; s: MethodStatus; gradient: string; recommended?: string; index?: number }) {
  const [open, setOpen] = useState(false);
  const st = statusOf(s);
  const pct = Math.round((Math.min(s.n, MASTER_N) / MASTER_N) * 100);
  return (
    <article className={cn("card animate-in relative flex flex-col overflow-hidden transition-all hover:-translate-y-1 hover:shadow-[var(--shadow-lg)]", recommended && "ring-2 ring-primary ring-offset-2 ring-offset-bg")} style={{ animationDelay: `${index * 70}ms` }}>
      <div className="h-1.5" style={{ background: gradient }} />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start gap-3">
          <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-2xl shadow-sm" style={{ background: gradient }}>
            <span className="drop-shadow">{m.emoji}</span>
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold leading-tight">{m.he}</h2>
            <p dir="ltr" className="text-sm text-fg-muted rtl:text-right">{m.en}</p>
          </div>
          {st === "done" ? (
            <span className="flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold text-success"><CheckCircle2 className="h-3.5 w-3.5" /> הושלמה</span>
          ) : st === "doing" ? (
            <span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">בתרגול</span>
          ) : (
            <span className="rounded-full bg-subtle px-2.5 py-1 text-xs text-fg-muted">חדשה</span>
          )}
        </div>
        {recommended && (
          <p className="mt-3 flex items-start gap-1.5 rounded-xl bg-primary-soft px-3 py-2 text-xs font-medium text-primary">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" /> <span>מומלצת לך עכשיו: {recommended}</span>
          </p>
        )}
        <p className="mt-3 leading-relaxed"><Rich text={m.what} /></p>
        <div className="mt-3 rounded-xl bg-subtle p-3 text-sm">
          <p className="mb-0.5 font-semibold">💡 למה זה עובד?</p>
          <p className="text-fg-muted"><Rich text={m.why} /></p>
        </div>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-3 flex items-center gap-1 self-start rounded-lg px-1 py-0.5 text-sm font-semibold text-primary hover:bg-primary-soft">
          <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")} />
          {open ? "הסתר" : `איך עושים את זה (${m.steps.length} שלבים) + דוגמה`}
        </button>
        {open && (
          <div className="animate-in mt-3 space-y-3 text-sm">
            <Steps steps={m.steps} gradient={gradient} />
            <div className="rounded-xl border border-dashed border-border-strong p-3">
              <p className="mb-1 font-semibold">📝 דוגמה: {m.example.title}</p>
              {m.example.body.map((x, i) => <p key={i} className="mt-1 leading-relaxed"><Rich text={x} /></p>)}
            </div>
          </div>
        )}
        <div className="mt-auto space-y-3 pt-5">
          <div>
            <div className="mb-1 flex justify-between text-xs text-fg-muted">
              <span>{s.n ? `${s.n} תשובות · ${s.acc}% הצלחה` : "עוד לא תרגלת"}</span>
              <span className="tabular-nums">{Math.min(s.n, MASTER_N)}/{MASTER_N}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-subtle" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`התקדמות בשיטה: ${Math.min(s.n, MASTER_N)} מתוך ${MASTER_N}`}>
              <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${pct}%`, background: st === "done" ? "var(--success)" : gradient }} />
            </div>
          </div>
          {s.due > 0 && <p className="rounded-lg bg-warning-soft px-2.5 py-1 text-xs font-semibold text-warning">⏰ {s.due} פריטים מחכים לחזרה</p>}
          <Link href={`/study/${subject}/${m.key}${s.due ? "?review=1" : ""}`} className="flex w-full items-center justify-center gap-2 rounded-xl py-3 font-semibold text-white shadow-md transition-transform hover:-translate-y-0.5 active:scale-[0.98]" style={{ background: gradient }}>
            <Dumbbell className="h-4 w-4" /> תרגל את השיטה
          </Link>
        </div>
      </div>
    </article>
  );
}
