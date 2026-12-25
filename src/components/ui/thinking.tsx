"use client";
import { useEffect, useState } from "react";
import { Spinner } from "@/components/ui/spinner";

/** "Thinking…" with the seconds that passed, and a word of explanation when it takes longer. */
export function Thinking({ label = "חושב…", slowHint = "שאלות ארוכות או עם קבצים לוקחות קצת יותר זמן" }: { label?: string; slowHint?: string }) {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => setS(Math.floor((Date.now() - t0) / 1000)), 500);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="flex flex-col gap-0.5 text-sm text-fg-muted" role="status">
      <span className="flex items-center gap-2">
        <Spinner className="h-4 w-4" /> {label}
        {s >= 3 && <span className="tabular-nums text-xs">({s} שנ׳)</span>}
      </span>
      {s >= 12 && s < 35 && <span className="text-xs">{slowHint}</span>}
      {s >= 35 && <span className="text-xs">עדיין עובד על זה. אם זה נתקע, אפשר לעצור ולנסות שוב — ספק AI אחר ייכנס אוטומטית.</span>}
    </span>
  );
}
