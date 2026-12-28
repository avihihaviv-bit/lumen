"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useNavFallback } from "./use-nav-fallback";

/** Position in the tab's history, where the browser tells it (Navigation API). */
const historyIndex = () => (window as unknown as { navigation?: { currentEntry?: { index: number } | null } }).navigation?.currentEntry?.index;

/**
 * Asks before leaving the page while `hasUnsaved()` is true.
 * - Links inside the app and the Back/Forward buttons: `asking` turns true and the page shows its own dialog.
 * - Closing or reloading the tab, or going to another site: the browser's own dialog (its text can't be changed).
 */
export function useLeaveGuard(hasUnsaved: () => boolean) {
  const router = useRouter();
  // Not location.pathname: when this mounts, the address bar may still show the page we came from.
  const path = usePathname();
  const fallback = useNavFallback();
  const [asking, setAsking] = useState(false);
  const go = useRef<(() => void) | null>(null);
  /** The user confirmed: let the next navigation through. */
  const allowed = useRef(false);

  const ask = useCallback((next: () => void) => {
    go.current = next;
    setAsking(true);
  }, []);

  useEffect(() => {
    allowed.current = false;
    let here: number | undefined;
    let undoing = false;
    // Any change to the page starts with one of these, so by then the position is up to date.
    const mark = () => {
      if (location.pathname === path) here = historyIndex();
    };

    // On window in the capture phase, so it runs before Next's own link handler.
    const click = (e: MouseEvent) => {
      if (allowed.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download") || a.isContentEditable) return;
      if (a.origin !== location.origin || a.pathname === path) return;
      const href = a.pathname + a.search + a.hash;
      if (!hasUnsaved()) return fallback(href);
      e.preventDefault();
      e.stopPropagation();
      ask(() => {
        router.push(href);
        fallback(href);
      });
    };

    const pop = (e: PopStateEvent) => {
      if (undoing) {
        undoing = false;
        e.stopImmediatePropagation();
        return;
      }
      if (allowed.current || location.pathname === path || !hasUnsaved()) return;
      // The address already changed: keep Next from following it, put it back, and ask.
      e.stopImmediatePropagation();
      const now = historyIndex();
      const delta = here !== undefined && now !== undefined && now !== here ? now - here : -1;
      undoing = true;
      history.go(-delta);
      ask(() => {
        history.go(delta);
        fallback();
      });
    };

    const unload = (e: BeforeUnloadEvent) => {
      if (allowed.current || !hasUnsaved()) return;
      e.preventDefault();
      e.returnValue = "";
    };

    window.addEventListener("input", mark, true);
    window.addEventListener("pointerdown", mark, true);
    window.addEventListener("keydown", mark, true);
    window.addEventListener("click", click, true);
    window.__leaveGuard = pop; // called first thing on popstate, see instrumentation-client.ts
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener("input", mark, true);
      window.removeEventListener("pointerdown", mark, true);
      window.removeEventListener("keydown", mark, true);
      window.removeEventListener("click", click, true);
      if (window.__leaveGuard === pop) delete window.__leaveGuard;
      window.removeEventListener("beforeunload", unload);
    };
  }, [ask, fallback, hasUnsaved, path, router]);

  const stay = useCallback(() => {
    go.current = null;
    setAsking(false);
  }, []);

  const leave = useCallback(() => {
    const next = go.current;
    go.current = null;
    setAsking(false);
    if (!next) return;
    allowed.current = true;
    next();
  }, []);

  /** router.push that asks first when something is unsaved. */
  const push = useCallback(
    (href: string) => {
      const go = () => {
        router.push(href);
        fallback(href);
      };
      if (hasUnsaved()) ask(go);
      else go();
    },
    [ask, fallback, hasUnsaved, router],
  );

  return { asking, stay, leave, push };
}
