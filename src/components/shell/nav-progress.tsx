"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * A thin bar at the top while the next page loads.
 * It replaces a route-level loading.tsx: with that Suspense boundary (Next 15.5) about one in six moves
 * in and out of a notebook never finished. Don't bring loading.tsx back without measuring that again.
 */
export function NavProgress() {
  const pathname = usePathname();
  const [from, setFrom] = useState<string | null>(null);
  useEffect(() => {
    let start: ReturnType<typeof setTimeout> | undefined;
    let stop: ReturnType<typeof setTimeout> | undefined;
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.origin !== location.origin || a.pathname === location.pathname || a.pathname.startsWith("/api/")) return;
      clearTimeout(start);
      clearTimeout(stop);
      const at = location.pathname;
      start = setTimeout(() => {
        // Already there, or a question ("leave the notebook?") stopped the move.
        if (location.pathname !== at || document.querySelector("dialog[open]")) return;
        setFrom(at);
        stop = setTimeout(() => setFrom(null), 10_000);
      }, 150);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clearTimeout(start);
      clearTimeout(stop);
    };
  }, []);
  if (from === null || from !== pathname) return null;
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-0 z-50 h-1 overflow-hidden bg-primary-soft">
      <span className="sr-only">טוען</span>
      <div className="nav-progress h-full bg-primary" aria-hidden />
    </div>
  );
}
