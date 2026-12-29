"use client";
import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { cn } from "@/lib/cn";

type View = "deck" | "practice" | "test" | "sheet";

/** A lesson deck with its test and its tips sheet: "📖 מצגת | ✏️ דף תרגול | 📝 מבחן | 💡 טיפים וטעויות", download of what is shown, and the view itself. */
export function DeckViewer({ id, title, hasTest, hasPractice, theme, extra }: { id: string; title: string; hasTest?: boolean; hasPractice?: boolean; theme: string; extra?: React.ReactNode }) {
  const [view, setView] = useState<View>("deck");
  const shown = (hasTest && view === "test") || (hasPractice && view === "practice") ? `${id}-${view}` : id;
  const sheetSrc = `/lessons/sheet/${id}${theme}`;
  const tab = (v: View, label: string) => (
    <button
      type="button"
      role="tab"
      tabIndex={view === v ? 0 : -1}
      onKeyDown={(e) => {
        const all = [...(e.currentTarget.parentElement?.children ?? [])] as HTMLElement[];
        const step = { ArrowLeft: 1, ArrowRight: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        const to = all[(all.indexOf(e.currentTarget) + step + all.length) % all.length];
        to.focus();
        to.click();
      }}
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
        <div className="flex flex-wrap gap-1 rounded-xl bg-subtle p-1" role="tablist" aria-label="מצגת, דף תרגול, מבחן או דף טיפים">
          {tab("deck", "📖 מצגת")}
          {hasPractice && tab("practice", "✏️ דף תרגול")}
          {hasTest && tab("test", "📝 מבחן")}
          {tab("sheet", "💡 טיפים וטעויות")}
        </div>
        <div className="flex items-center gap-3">
          {extra}
          {view === "sheet" ? (
            <a className="inline-flex items-center gap-1 text-sm text-primary hover:underline" href={sheetSrc} target="_blank" rel="noopener">
              <Printer className="h-4 w-4" /> פתיחה להדפסה
            </a>
          ) : (
            <a className="inline-flex items-center gap-1 text-sm text-primary hover:underline" href={`/lessons/deck/${shown}?download=1`}>
              <Download className="h-4 w-4" /> {shown === id ? "הורדת המצגת" : view === "test" ? "הורדת המבחן" : "הורדת דף התרגול"}
            </a>
          )}
        </div>
      </div>
      {view === "test" && hasTest && <p className="text-sm text-fg-muted">ניסיון אחד לכל שאלה, בלי רמזים. הציון נשמר כשמגיעים לשקף האחרון.</p>}
      {view === "practice" && hasPractice && (
        <p className="text-sm text-fg-muted">
          הרבה תרגילים, אפשר לנסות שוב ושוב. רוצים לפתור על נייר?{" "}
          <a className="text-primary hover:underline" href={`/lessons/sheet/${id}-practice${theme}`} target="_blank" rel="noopener">
            להדפסה, עם תשובות בסוף
          </a>
        </p>
      )}
      {view === "sheet" && <p className="text-sm text-fg-muted">דף חזרה לפני מבחן: הטיפים, הטעויות הנפוצות והנוסחאות מהמצגת — אפשר להדפיס או לשמור כ-PDF.</p>}
      <iframe
        key={view === "sheet" ? "sheet" : shown}
        src={view === "sheet" ? sheetSrc : `/lessons/deck/${shown}${theme}`}
        title={view === "sheet" ? `טיפים וטעויות · ${title}` : shown === id ? title : view === "test" ? `מבחן · ${title}` : `דף תרגול · ${title}`}
        allow="fullscreen; autoplay"
        allowFullScreen
        className="card h-[calc(100dvh-9.5rem)] min-h-[440px] w-full scroll-mt-20 overflow-hidden p-0 lg:h-[calc(100dvh-14rem)] lg:min-h-[600px]"
      />
    </div>
  );
}
