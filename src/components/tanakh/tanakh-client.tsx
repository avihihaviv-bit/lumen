"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download } from "lucide-react";
import { Alert, Badge } from "@/components/ui/misc";
import { useDeckMessages } from "@/components/lessons/use-deck-messages";

export type DeckStats = Record<string, { last: number; best: number; count: number }>;

const label = (p: number) => (p >= 90 ? { text: "מצוין", tone: "success" as const } : p >= 75 ? { text: "טוב מאוד", tone: "success" as const } : p >= 50 ? { text: "בדרך הנכונה", tone: "warning" as const } : { text: "כדאי לחזור", tone: "danger" as const });

export function TanakhClient({ lessons, stats, currentId, theme }: { lessons: { id: string; title: string; desc: string }[]; stats: DeckStats; currentId: string; theme: string }) {
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  useDeckMessages((pct) => setNotice(`התוצאה נשמרה: ${pct}% · ${label(pct).text}`));
  const current = lessons.find((x) => x.id === currentId) ?? lessons[0];
  const go = (id: string) => router.push(`/tanakh?l=${encodeURIComponent(id)}`, { scroll: false });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {lessons.map((x) => {
          const s = stats[x.id];
          const active = x.id === current.id;
          return (
            <button
              key={x.id}
              type="button"
              onClick={() => go(x.id)}
              className={`card p-3 text-start transition-colors ${active ? "border-primary bg-primary-soft ring-2 ring-primary" : "hover:bg-subtle"}`}
              aria-current={active ? "page" : undefined}
            >
              <div className="text-sm font-semibold">{x.title}</div>
              <div className="mt-0.5 line-clamp-2 text-xs text-fg-muted">{x.desc}</div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                {s ? (
                  <>
                    <Badge tone={label(s.last).tone}>{label(s.last).text}</Badge>
                    <span className="text-fg-muted">
                      אחרון {s.last}% · שיא {s.best}%
                    </span>
                  </>
                ) : (
                  <span className="text-fg-muted">עוד לא תורגל</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {notice && <Alert tone="success">{notice}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-fg-muted">התוצאה נשמרת כשמגיעים לשקף הסיכום. 🙋 &quot;לא הבנתי&quot; שולח את השקף למורה AI.</div>
        <a className="inline-flex items-center gap-1 text-sm text-primary hover:underline" href={`/lessons/deck/${current.id}?download=1`}>
          <Download className="h-4 w-4" /> הורדת המצגת כקובץ
        </a>
      </div>

      <iframe
        key={current.id}
        src={`/lessons/deck/${current.id}${theme}`}
        title={current.title}
        allow="fullscreen; autoplay"
        allowFullScreen
        className="card h-[calc(100dvh-9.5rem)] min-h-[440px] w-full scroll-mt-20 overflow-hidden p-0 lg:h-[calc(100dvh-14rem)] lg:min-h-[600px]"
      />
    </div>
  );
}
