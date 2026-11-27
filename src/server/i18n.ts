import "server-only";
import { cookies } from "next/headers";
import { defaultLocale, getDictionary, isLocale, type Locale } from "@/i18n";
import { getCurrentUser } from "./auth";

export async function getLocale(): Promise<Locale> {
  const u = await getCurrentUser();
  if (u && isLocale(u.prefs.locale)) return u.prefs.locale;
  const c = (await cookies()).get("lumen_locale")?.value;
  return isLocale(c) ? c : defaultLocale;
}

export async function getT() {
  return getDictionary(await getLocale());
}
