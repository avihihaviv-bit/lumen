"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronLeft, ChevronRight, Check, CloudOff, Loader2, Minus, Palette, Plus, Printer, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { coverOf } from "@/lib/notebooks";
import { addPage, deleteNotebook, deletePage, savePage } from "@/server/actions/notebooks";
import { NotebookCover } from "./cover";
import { CoverForm, type CoverValues, type SubjectOption } from "./cover-form";

export type PageView = { id: string; title: string; content: string; updatedAt: string };
type SaveState = "saved" | "dirty" | "saving" | "error";
const SIZES = ["text-base", "text-lg", "text-xl"] as const;

/** Writing in a notebook: lined paper, autosave, page tabs, cover editing. */
export function NotebookEditor({ id, cover, pages: initialPages, subjects, startPage }: { id: string; cover: CoverValues; pages: PageView[]; subjects: SubjectOption[]; startPage?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [c, setC] = useState(cover);
  const [pages, setPages] = useState(initialPages);
  const [i, setI] = useState(() => {
    const k = startPage ? initialPages.findIndex((p) => p.id === startPage) : -1;
    return k >= 0 ? k : Math.max(0, initialPages.length - 1);
  });
  const [state, setState] = useState<SaveState>("saved");
  const [editCover, setEditCover] = useState(false);
  const [size, setSize] = useState(0);
  const area = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSave = useRef<PageView | null>(null);
  const page = pages[i];
  const col = coverOf(c.color);

  useEffect(() => {
    const s = Number(localStorage.getItem("lumen:nb-size"));
    if (s >= 0 && s < SIZES.length) setSize(s);
  }, []);

  /** Sends the latest unsaved page; called after a pause in typing, on page switch and when leaving. */
  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pendingSave.current;
    if (!p) return;
    pendingSave.current = null;
    setState("saving");
    const r = await savePage({ id: p.id, title: p.title, content: p.content });
    if (r.ok) setState(pendingSave.current ? "dirty" : "saved");
    else {
      pendingSave.current ??= p;
      setState("error");
      toast({ tone: "error", title: "לא נשמר", body: r.error });
    }
  }, [toast]);

  const edit = (patch: Partial<PageView>) => {
    const next = { ...page, ...patch };
    setPages((ps) => ps.map((p, k) => (k === i ? next : p)));
    pendingSave.current = next;
    setState("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 700);
  };

  // Save when the tab is hidden or closed, and warn if something is still unsaved.
  useEffect(() => {
    const hide = () => document.visibilityState === "hidden" && void flush();
    const before = (e: BeforeUnloadEvent) => {
      if (pendingSave.current) {
        void flush();
        e.preventDefault();
      }
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("beforeunload", before);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("beforeunload", before);
      void flush();
    };
  }, [flush]);

  // The paper grows with the text, so the whole page scrolls like a real notebook.
  useEffect(() => {
    const t = area.current;
    if (!t) return;
    t.style.height = "0px";
    t.style.height = `${Math.max(t.scrollHeight, 16 * 32)}px`;
  }, [page?.content, i, size]);

  const go = async (k: number) => {
    if (k < 0 || k >= pages.length || k === i) return;
    await flush();
    setI(k);
    window.scrollTo({ top: 0 });
  };

  const newPage = async () => {
    await flush();
    const r = await addPage({ notebookId: id });
    if (!r.ok) return toast({ tone: "error", title: r.error });
    setPages((ps) => [...ps, r.data]);
    setI(pages.length);
    setTimeout(() => area.current?.focus(), 50);
  };

  const removePage = async () => {
    const empty = !page.title.trim() && !page.content.trim();
    if (!empty && !confirm(pages.length > 1 ? "למחוק את הדף הזה?" : "זה הדף היחיד — לנקות אותו?")) return;
    if (timer.current) clearTimeout(timer.current);
    pendingSave.current = null;
    const r = await deletePage({ id: page.id });
    if (!r.ok) return toast({ tone: "error", title: r.error });
    if (r.data.emptied) setPages((ps) => ps.map((p, k) => (k === i ? { ...p, title: "", content: "" } : p)));
    else {
      setPages((ps) => ps.filter((_, k) => k !== i));
      setI((k) => Math.max(0, k - 1));
    }
    setState("saved");
  };

  const removeNotebook = async () => {
    if (!confirm(`למחוק את המחברת "${c.title}" על כל הדפים שלה? אי אפשר לשחזר.`)) return;
    const r = await deleteNotebook({ id });
    if (!r.ok) return toast({ tone: "error", title: r.error });
    router.push("/notebooks");
  };

  const words = page.content.trim() ? page.content.trim().split(/\s+/).length : 0;

  /** Sends this page to the AI tutor with a request (the tutor page reads it from sessionStorage). */
  const askTutor = async (request: string) => {
    await flush();
    const text = `${page.title.trim() ? `"${page.title.trim()}"\n` : ""}${page.content.trim()}`.slice(0, 6000);
    try {
      sessionStorage.setItem("lumen:ask", `זה דף מהמחברת שלי ב${c.title}:\n"""\n${text}\n"""\n\n${request}`);
    } catch {}
    router.push("/tutor?ask=1");
  };
  const canAsk = page.content.trim().length >= 15;

  return (
    <div className="notebook-print mx-auto max-w-3xl">
      {/* header: back, mini cover, name, save state */}
      <div className="mb-4 flex items-center gap-3">
        <Link href="/notebooks" className="hit rounded-lg p-2 text-fg-muted hover:bg-subtle" aria-label="חזרה למדף">
          <ArrowRight className="h-5 w-5" />
        </Link>
        <button type="button" onClick={() => setEditCover(true)} className="w-10 shrink-0" aria-label="עריכת הכריכה">
          <NotebookCover title="" color={c.color} emoji={c.emoji} size="sm" className="[&>div:nth-child(3)]:hidden" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold">{c.title}</h1>
          {c.subtitle && <div className="truncate text-sm text-fg-muted">{c.subtitle}</div>}
        </div>
        <div className="print:hidden"><SaveBadge state={state} /></div>
      </div>

      {/* toolbar */}
      <div className="mb-3 flex flex-wrap items-center gap-2 print:hidden">
        <Button variant="soft" size="sm" onClick={newPage}>
          <Plus className="h-4 w-4" /> דף חדש
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setEditCover(true)}>
          <Palette className="h-4 w-4" /> כריכה וצבע
        </Button>
        <span className="hidden sm:contents">
          <Button variant="ghost" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> הדפסה
          </Button>
        </span>
        <div className="ms-auto flex items-center rounded-lg bg-subtle" role="group" aria-label="גודל הכתב">
          <button type="button" className="hit rounded-lg p-2 disabled:opacity-40" disabled={size === 0} onClick={() => (setSize(size - 1), localStorage.setItem("lumen:nb-size", String(size - 1)))} aria-label="כתב קטן יותר">
            <Minus className="h-4 w-4" />
          </button>
          <span className="px-1 text-sm font-semibold">א</span>
          <button type="button" className="hit rounded-lg p-2 disabled:opacity-40" disabled={size === SIZES.length - 1} onClick={() => (setSize(size + 1), localStorage.setItem("lumen:nb-size", String(size + 1)))} aria-label="כתב גדול יותר">
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* page tabs */}
      {pages.length > 1 && (
        <div className="scrollbar-thin -mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-1 print:hidden" role="tablist" aria-label="דפים">
          {pages.map((p, k) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={k === i}
              onClick={() => go(k)}
              className={cn("max-w-40 shrink-0 truncate rounded-lg border px-3 py-2 text-sm transition sm:py-1.5", k === i ? "border-transparent font-semibold text-white shadow-sm" : "border-border bg-elevated text-fg-muted hover:text-fg")}
              style={k === i ? { background: col.from } : undefined}
            >
              {p.title.trim() || `דף ${k + 1}`}
            </button>
          ))}
        </div>
      )}

      {/* the paper */}
      <div className="relative">
        <div className="absolute inset-y-0 -right-1.5 w-3 rounded-r-lg sm:-right-2.5 sm:w-4" style={{ background: `linear-gradient(to left, ${col.to}, ${col.from})` }} aria-hidden />
        <article className={cn("paper relative overflow-hidden rounded-xl rounded-r-sm border border-border shadow-[var(--shadow-lg)]", c.paper !== "blank" && `paper-${c.paper}`)}>
          <div className={cn("pt-[calc(var(--lh)*1)] pb-[calc(var(--lh)*2)] pe-4 sm:pe-8", c.paper === "lines" ? "ps-14" : "ps-4 sm:ps-8")}>
            <input
              value={page.title}
              onChange={(e) => edit({ title: e.target.value })}
              placeholder="כותרת"
              maxLength={120}
              aria-label="כותרת הדף"
              dir="auto"
              className="block h-[calc(var(--lh)*2)] w-full border-0 bg-transparent text-2xl font-bold leading-[calc(var(--lh)*2)] shadow-none outline-none focus:outline-none focus:ring-0 focus-visible:outline-none"
            />
            <textarea
              ref={area}
              value={page.content}
              onChange={(e) => edit({ content: e.target.value })}
              placeholder="מתחילים לכתוב כאן…"
              aria-label="תוכן הדף"
              dir="auto"
              spellCheck
              className={cn("block w-full resize-none overflow-hidden border-0 p-0 shadow-none outline-none focus:outline-none focus:ring-0 focus-visible:outline-none", SIZES[size])}
            />
          </div>
          <div className="absolute bottom-2 left-4 text-xs opacity-50">{i + 1}</div>
        </article>
      </div>

      {/* the AI tutor, on this page */}
      <div className="mt-4 rounded-2xl border border-border bg-elevated p-3 print:hidden">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <Sparkles className="h-4 w-4 text-primary" /> המורה AI על הדף הזה
        </div>
        {canAsk ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="soft" size="sm" onClick={() => askTutor("תבדוק את מה שכתבתי: תגיד מה נכון, תתקן טעויות (בתוכן, בכתיב ובניסוח) ותסביר כל תיקון. אל תכתוב את הכול מחדש.")}>
              ✅ תבדוק את מה שכתבתי
            </Button>
            <Button variant="soft" size="sm" onClick={() => askTutor("תסביר לי את החומר שבדף הזה בדרך פשוטה, עם דוגמה משלך, ואז תשאל אותי שאלה אחת לבדוק שהבנתי.")}>
              💡 תסביר לי
            </Button>
            <Button variant="soft" size="sm" onClick={() => askTutor("תעשה לי בוחן קצר על הדף הזה: 5 שאלות, אחת בכל פעם. חכה לתשובה שלי לפני השאלה הבאה, ובסוף תגיד מה כדאי לחזור עליו.")}>
              📝 בוחן על הדף
            </Button>
          </div>
        ) : (
          <p className="text-sm text-fg-muted">כתבו קצת בדף, והמורה יוכל לבדוק, להסביר או לעשות בוחן עליו.</p>
        )}
      </div>

      {/* footer: page navigation */}
      <div className="mt-4 flex items-center justify-between gap-2 text-sm print:hidden">
        <Button variant="outline" size="sm" onClick={() => go(i - 1)} disabled={i === 0}>
          <ChevronRight className="h-4 w-4" /> הקודם
        </Button>
        <div className="text-center text-fg-muted">
          דף {i + 1} מתוך {pages.length}
          {words > 0 && <span className="hidden sm:inline"> · {words} מילים</span>}
        </div>
        {i < pages.length - 1 ? (
          <Button variant="outline" size="sm" onClick={() => go(i + 1)}>
            הבא <ChevronLeft className="h-4 w-4" />
          </Button>
        ) : (
          <Button variant="outline" size="sm" onClick={newPage}>
            <Plus className="h-4 w-4" /> דף חדש
          </Button>
        )}
      </div>

      <div className="mt-8 flex flex-wrap justify-center gap-2 border-t border-border pt-4 print:hidden">
        <Button variant="ghost" size="sm" onClick={removePage}>
          <Trash2 className="h-4 w-4" /> {pages.length > 1 ? "מחיקת הדף" : "ניקוי הדף"}
        </Button>
        <Button variant="ghost" size="sm" className="text-danger" onClick={removeNotebook}>
          <Trash2 className="h-4 w-4" /> מחיקת המחברת
        </Button>
      </div>

      {editCover && (
        <CoverForm
          open
          editId={id}
          initial={c}
          subjects={subjects}
          onClose={() => setEditCover(false)}
          onSaved={(_, v) => {
            setC(v);
            setEditCover(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function SaveBadge({ state }: { state: SaveState }) {
  if (state === "error")
    return (
      <span className="flex items-center gap-1 text-sm text-danger" role="status">
        <CloudOff className="h-4 w-4" /> לא נשמר
      </span>
    );
  if (state === "saved")
    return (
      <span className="flex items-center gap-1 text-sm text-success" role="status">
        <Check className="h-4 w-4" /> נשמר
      </span>
    );
  return (
    <span className="flex items-center gap-1 text-sm text-fg-muted" role="status">
      <Loader2 className="h-4 w-4 animate-spin" /> שומר…
    </span>
  );
}
