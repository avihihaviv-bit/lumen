/**
 * Runs before the app starts. Next's router listens to "popstate" (the Back button) itself, and removes
 * the current page before any listener added later gets to run. So the listener that lets a page ask
 * "leave without saving?" has to be added here, first. The page sets window.__leaveGuard (use-leave-guard.ts).
 */
window.addEventListener("popstate", (e) => window.__leaveGuard?.(e), true);

declare global {
  interface Window {
    __leaveGuard?: (e: PopStateEvent) => void;
  }
}

export {};
