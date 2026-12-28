"use client";
import { useEffect, useState } from "react";
import { Moon, Sun, Monitor } from "lucide-react";
import { setTheme } from "@/server/actions/prefs";

const order = ["light", "dark", "system"] as const;
type Theme = (typeof order)[number];

export function applyTheme(t: Theme) {
  const resolved = t === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : t;
  document.documentElement.dataset.theme = resolved;
  document.cookie = `lumen_theme=${t};path=/;max-age=31536000;samesite=lax`;
}

export function ThemeToggle({ initial }: { initial: string }) {
  const [theme, set] = useState<Theme>((order as readonly string[]).includes(initial) ? (initial as Theme) : "system");
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    // Changed on the settings page.
    setSeen(initial);
    if ((order as readonly string[]).includes(initial)) set(initial as Theme);
  }
  // "Like the device" follows the device also when it changes while the app is open.
  useEffect(() => {
    if (theme !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const follow = () => applyTheme("system");
    mq.addEventListener("change", follow);
    return () => mq.removeEventListener("change", follow);
  }, [theme]);
  const next = () => {
    const t = order[(order.indexOf(theme) + 1) % order.length];
    set(t);
    applyTheme(t);
    void setTheme({ theme: t });
  };
  const label = { light: "מצב בהיר", dark: "מצב כהה", system: "לפי המערכת" }[theme];
  return (
    <button type="button" onClick={next} className="grid h-9 w-9 place-items-center rounded-lg text-fg-muted hover:bg-subtle" aria-label={`ערכת צבעים: ${label}`} title={label}>
      {theme === "light" ? <Sun className="h-[18px] w-[18px]" /> : theme === "dark" ? <Moon className="h-[18px] w-[18px]" /> : <Monitor className="h-[18px] w-[18px]" />}
    </button>
  );
}
