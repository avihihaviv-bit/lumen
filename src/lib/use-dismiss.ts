"use client";
import { useEffect, useRef } from "react";

/** Closes an open menu on Escape or a press outside it. Put the ref on the element that holds both the button and the menu. */
export function useDismiss<T extends HTMLElement>(open: boolean, close: () => void) {
  const ref = useRef<T>(null);
  const latest = useRef(close);
  useEffect(() => void (latest.current = close));
  useEffect(() => {
    if (!open) return;
    const press = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && latest.current();
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      latest.current();
      ref.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return ref;
}
