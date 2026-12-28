import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

/** Gradient banner for Smart Study pages: big emoji, title, subtitle, stat chips and actions. */
export function StudyHero({ gradient, emoji, title, subtitle, back, chips, children, compact }: { gradient: string; emoji: string; title: string; subtitle?: React.ReactNode; back?: { href: string; label: string }; chips?: { label: string; value: React.ReactNode }[]; children?: React.ReactNode; compact?: boolean }) {
  return (
    <section className={cn("smart-hero relative mb-5 overflow-hidden rounded-3xl text-white shadow-[var(--shadow-lg)]", compact ? "p-5" : "p-6 sm:p-8")} style={{ background: gradient }}>
      <span aria-hidden className={cn("pointer-events-none absolute select-none opacity-20 -bottom-6 -left-4 rotate-12", compact ? "text-8xl" : "text-[9rem]")}>{emoji}</span>
      <div className="relative space-y-3">
        {back && (
          <Link href={back.href} className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur transition-colors hover:bg-white/25">
            <ChevronRight className="h-3.5 w-3.5 ltr:rotate-180" />
            {back.label}
          </Link>
        )}
        <div className="flex items-center gap-3">
          <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-2xl bg-white/20 backdrop-blur", compact ? "h-12 w-12 text-2xl" : "h-14 w-14 text-3xl")}>{emoji}</span>
          <div className="min-w-0">
            <h1 className={cn("font-extrabold tracking-tight", compact ? "text-2xl" : "text-3xl")}>{title}</h1>
            {subtitle && <p className="mt-0.5 text-sm text-white/85">{subtitle}</p>}
          </div>
        </div>
        {chips && chips.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {chips.map((c) => (
              <span key={c.label} className="rounded-2xl bg-white/15 px-3 py-1.5 text-sm backdrop-blur">
                <b className="tabular-nums">{c.value}</b> <span className="text-white/85">{c.label}</span>
              </span>
            ))}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}

/** White pill button that sits on a gradient banner. */
export function HeroLink({ href, children, solid }: { href: string; children: React.ReactNode; solid?: boolean }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-transform hover:-translate-y-0.5 active:scale-95", solid ? "bg-white text-[#3b2fc9] shadow-md" : "bg-white/15 text-white backdrop-blur hover:bg-white/25")}>
      {children}
    </Link>
  );
}
