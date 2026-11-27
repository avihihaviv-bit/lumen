export function Logo({ compact = false }: { compact?: boolean }) {
  // CSS gradient (not an SVG <defs> gradient) so multiple logos on a page never clash on ids.
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="hero-gradient grid h-9 w-9 shrink-0 place-items-center rounded-[10px] shadow-sm" aria-hidden>
        <svg viewBox="0 0 64 64" className="h-7 w-7">
          <path d="M32 13l4.6 11.4L48 29l-11.4 4.6L32 45l-4.6-11.4L16 29l11.4-4.6z" fill="#fff" />
          <circle cx="46" cy="46" r="4" fill="#fff" opacity=".8" />
        </svg>
      </span>
      {!compact && <span className="text-xl font-bold tracking-tight">Lumen</span>}
    </span>
  );
}
