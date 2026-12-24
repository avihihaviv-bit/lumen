import { cn } from "@/lib/cn";
import { coverOf } from "@/lib/notebooks";

/**
 * A notebook cover: bound on the right (like a Hebrew notebook), stitched spine, an elastic
 * band, a white label with the subject's name, an optional sticker and page edges.
 */
export function NotebookCover({ title, subtitle, color, emoji, size = "md", className }: { title: string; subtitle?: string; color: string; emoji?: string; size?: "sm" | "md"; className?: string }) {
  const c = coverOf(color);
  const big = size === "md";
  return (
    <div
      className={cn("relative aspect-[3/4] w-full select-none overflow-visible rounded-l-2xl rounded-r-md", className)}
      style={{
        background: `radial-gradient(120% 80% at 20% 10%, rgba(255,255,255,.22), transparent 55%), linear-gradient(150deg, ${c.from}, ${c.to})`,
        boxShadow: "-3px 3px 0 -1px #fff, -3px 3px 0 0 #d6d8de, -6px 6px 0 -1px #fff, -6px 6px 0 0 #d6d8de, 0 14px 28px -10px rgba(15,23,42,.45)",
      }}
      aria-hidden
    >
      {/* spine with stitching */}
      <div className="absolute inset-y-0 right-0 w-[11%] rounded-r-md bg-black/20">
        <div className="absolute inset-y-2 left-1/2 border-l-2 border-dashed border-white/35" />
      </div>
      {/* elastic band */}
      <div className="absolute inset-y-0 left-[12%] w-[5%] bg-black/25 shadow-[inset_1px_0_0_rgba(255,255,255,.15)]" />
      {/* label */}
      <div className={cn("absolute inset-x-[20%] top-[22%] rounded-lg bg-white/95 text-center text-slate-800 shadow-sm", big ? "px-2 py-2.5" : "px-1.5 py-1.5")}>
        <div className={cn("truncate font-extrabold leading-tight", big ? "text-lg" : "text-sm")} dir="auto">
          {title || "מחברת"}
        </div>
        {subtitle ? (
          <div className={cn("mt-0.5 truncate text-slate-500", big ? "text-xs" : "text-[10px]")} dir="auto">
            {subtitle}
          </div>
        ) : null}
        <div className={cn("mx-auto mt-1.5 space-y-1", big ? "w-3/4" : "w-2/3")}>
          <div className="h-px bg-slate-300" />
          <div className="h-px bg-slate-300" />
        </div>
      </div>
      {emoji ? <div className={cn("absolute bottom-[8%] left-[22%] drop-shadow-md", big ? "text-4xl" : "text-2xl")}>{emoji}</div> : null}
    </div>
  );
}
