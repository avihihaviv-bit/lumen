"use client";
import { useCallback, useEffect, useRef } from "react";

const WAIT_MS = 2500;

/**
 * Moving in and out of a notebook sometimes never finishes: React keeps the transition suspended although
 * everything it waited for has arrived (seen with Next 15.5.29 and 15.5.31). Call the returned function when such a
 * navigation starts; if this component is still on screen after a while, the browser loads the page itself.
 */
export function useNavFallback() {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  /** `href`: where to. Leave it out for Back/Forward, where the address changes by itself. */
  return useCallback((href?: string) => {
    if (timer.current) clearTimeout(timer.current);
    const from = location.pathname;
    timer.current = setTimeout(() => {
      if (location.pathname !== from) location.reload();
      else if (href) location.assign(href);
    }, WAIT_MS);
  }, []);
}
