import { he, type Dictionary } from "./he";
import { en } from "./en";

export const locales = ["he", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "he";
export const rtlLocales: Locale[] = ["he"];

function merge<T>(base: T, over: unknown): T {
  if (!over || typeof over !== "object" || Array.isArray(base)) return (over as T) ?? base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over as Record<string, unknown>)) {
    const b = (base as Record<string, unknown>)[k];
    out[k] = b && typeof b === "object" && !Array.isArray(b) ? merge(b, v) : (v ?? b);
  }
  return out as T;
}

const cache = new Map<Locale, Dictionary>();
export function getDictionary(locale: Locale): Dictionary {
  if (!cache.has(locale)) cache.set(locale, locale === "en" ? merge(he, en) : he);
  return cache.get(locale)!;
}

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (locales as readonly string[]).includes(v);
}

export function dirOf(locale: Locale): "rtl" | "ltr" {
  return rtlLocales.includes(locale) ? "rtl" : "ltr";
}

export type { Dictionary };
