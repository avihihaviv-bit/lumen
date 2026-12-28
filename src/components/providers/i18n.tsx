"use client";
import "./action-network";
import { createContext, useContext } from "react";
import type { Dictionary, Locale } from "@/i18n";

const Ctx = createContext<{ dict: Dictionary; locale: Locale } | null>(null);

export function I18nProvider({ dict, locale, children }: { dict: Dictionary; locale: Locale; children: React.ReactNode }) {
  return <Ctx.Provider value={{ dict, locale }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n outside provider");
  return v;
}
