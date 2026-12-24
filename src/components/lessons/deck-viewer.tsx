"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { cn } from "@/lib/cn";

/** A lesson deck with its test: "📖 מצגת | 📝 מבחן" switch, download of what is shown, and the deck itself. */
export function DeckViewer({ id, title, hasTest, theme, extra }: { id: string; title: string; hasTest?: boolean; theme: string; extra?: React.ReactNode }) {
  const [view, setView] = useState<"deck" | "test">("deck");
  const shown = hasTest && view === "test" ? `${id}-test` : id;
  const tab = (v: "deck" | "test", label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={view === v}
      onClick={() => setView(v)}
      className={cn("rounded-lg px-4 py-1.5 text-sm font-semibold", view === v ? "bg-elevated shadow-sm text-fg" : "text-fg-muted hover:text-fg")}
    >
      {label}
    </button>
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {hasTest ? (
          <div className="flex gap-1 rounded-xl bg-subtle p-1" role="tablist" aria-label="מצגת או מבחן">
            {tab("deck", "📖 מצגת")}
            {tab("test", "📝 מבחן")}
          </div>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-3">
          {extra}
          <a className="inline-flex items-center gap-1 text-sm text-primary hover:underline" href={`/lessons/deck/${shown}?download=1`}>
            <Download className="h-4 w-4" /> {view === "test" && hasTest ? "הורדת המבחן" : "הורדת המצגת"}
          </a>
        </div>
      </div>
      {view === "test" && hasTest && <p className="text-sm text-fg-muted">ניסיון אחד לכל שאלה, בלי רמזים. הציון נשמר כשמגיעים לשקף האחרון.</p>}
      <iframe
        key={shown}
        src={`/lessons/deck/${shown}${theme}`}
        title={view === "test" && hasTest ? `מבחן · ${title}` : title}
        allow="fullscreen; autoplay"
        allowFullScreen
        className="card h-[calc(100dvh-9.5rem)] min-h-[440px] w-full scroll-mt-20 overflow-hidden p-0 lg:h-[calc(100dvh-14rem)] lg:min-h-[600px]"
      />
    </div>
  );
}
