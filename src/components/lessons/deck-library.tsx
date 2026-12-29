"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Badge } from "@/components/ui/misc";
import { useDeckMessages } from "@/components/lessons/use-deck-messages";
import { DeckViewer } from "./deck-viewer";

export type DeckStats = Record<string, { last: number; best: number; count: number }>;

const label = (p: number) => (p >= 90 ? { text: "מצוין", tone: "success" as const } : p >= 75 ? { text: "טוב מאוד", tone: "success" as const } : p >= 50 ? { text: "בדרך הנכונה", tone: "warning" as const } : { text: "כדאי לחזור", tone: "danger" as const });

/** A subject's built-in decks: cards with real results, the deck itself, download, and "לא הבנתי" to the tutor. */
export function DeckLibrary({ lessons, stats, currentId, theme, basePath }: { lessons: { id: string; title: string; desc: string; hasTest?: boolean; hasPractice?: boolean }[]; stats: DeckStats; currentId: string; theme: string; basePath: string }) {
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  useDeckMessages((pct) => setNotice(`התוצאה נשמרה: ${pct}% · ${label(pct).text}`));
  const current = lessons.find((x) => x.id === currentId) ?? lessons[0];
  const go = (id: string) => router.push(`${basePath}?l=${encodeURIComponent(id)}`, { scroll: false });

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
                {stats[`${x.id}-practice`] && <Badge tone={label(stats[`${x.id}-practice`].last).tone}>✏️ תרגול {stats[`${x.id}-practice`].last}%</Badge>}
                {stats[`${x.id}-test`] && <Badge tone={label(stats[`${x.id}-test`].last).tone}>📝 מבחן {stats[`${x.id}-test`].last}%</Badge>}
              </div>
            </button>
          );
        })}
      </div>

      {notice && <Alert tone="success">{notice}</Alert>}

      <DeckViewer key={current.id} id={current.id} title={current.title} hasTest={current.hasTest} hasPractice={current.hasPractice} theme={theme} extra={<span className="hidden text-sm text-fg-muted sm:inline">🙋 &quot;לא הבנתי&quot; שולח את השקף למורה AI</span>} />
    </div>
  );
}
