"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Copy, ChevronLeft, ChevronRight, Check, CloudOff, Loader2, Minus, Palette, Plus, Printer, Send, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { coverOf } from "@/lib/notebooks";
import { addPage, deleteNotebook, deletePage, duplicatePage, movePage } from "@/server/actions/notebooks";
import { NotebookCover } from "./cover";
import { RichPage } from "./rich-page";
import { contentToText } from "@/lib/notebook-content";
import { SubmitDialog } from "./submit-dialog";
import { useLeaveGuard } from "./use-leave-guard";
import { CoverForm, type CoverValues, type SubjectOption } from "./cover-form";

export type PageView = { id: string; title: string; content: string; updatedAt: string };
type SaveState = "saved" | "dirty" | "saving" | "error";
type LocalDraft = { title: string; content: string; at: number; base?: string };
const localKey = (id: string) => `lumen:nb-page:${id}`;
function keepLocal(p: PageView) {
  try {
    localStorage.setItem(localKey(p.id), JSON.stringify({ title: p.title, content: p.content, at: Date.now(), base: p.updatedAt }));
  } catch {}
}
function readLocal(id: string): LocalDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(localKey(id)) ?? "null") as LocalDraft | null;
    return d && typeof d.content === "string" && typeof d.title === "string" && typeof d.at === "number" ? d : null;
  } catch {
    return null;
  }
}
/** Drops the device copy once the server has it (unless it changed again meanwhile). */
function clearLocal(p: PageView) {
  const d = readLocal(p.id);
  if (d && d.title === p.title && d.content === p.content) try {
      localStorage.removeItem(localKey(p.id));
    } catch {}
}
/** This tab, so that its own saves are not taken for changes made on another device. */
function tabId() {
  try {
    const k = "lumen:tab";
    const v = sessionStorage.getItem(k) ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
    sessionStorage.setItem(k, v);
    return v;
  } catch {
    return undefined;
  }
}
const SIZES = ["text-base", "text-lg", "text-xl"] as const;

/** Writing in a notebook: lined paper, autosave, page tabs, cover editing. */
export function NotebookEditor({ id, cover, pages: initialPages, subjects, startPage, googleClientId = null }: { id: string; cover: CoverValues; pages: PageView[]; subjects: SubjectOption[]; startPage?: string; googleClientId?: string | null }) {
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
  /** Width of the paper when "submit" was pressed, so the PDF looks like the screen. */
  const [submitting, setSubmitting] = useState<number | null>(null);
  const paper = useRef<HTMLElement>(null);
  const [size, setSize] = useState(0);
  /** Counts page clearings, so the editor opens again on the empty page. */
  const [cleared, setCleared] = useState(0);
  const [fresh, setFresh] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Pages with changes the server has not confirmed yet, by page id. */
  const unsaved = useRef(new Map<string, PageView>());
  const page = pages[i];
  const col = coverOf(c.color);

  useEffect(() => {
    const s = Number(localStorage.getItem("lumen:nb-size"));
    if (s >= 0 && s < SIZES.length) setSize(s);
  }, []);

  /**
   * Saving, so nothing is ever lost:
   * 1. every change is first kept on this device (localStorage), right away;
   * 2. it is sent to the server half a second after typing stops;
   * 3. when leaving the notebook, switching apps or closing the tab, the save goes with
   *    fetch keepalive, which the browser finishes even after the page is gone;
   * 4. on opening, a change kept on the device that the server doesn't have yet is restored and saved.
   */
  const send = useCallback(async (p: PageView, leaving = false) => {
    const body = JSON.stringify({ title: p.title, content: p.content, base: p.updatedAt, tab: tabId() });
    const r = await fetch(`/api/notebooks/pages/${p.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      // keepalive bodies are limited to 64 KB (Hebrew is 2 bytes a letter); bigger pages go as a normal request.
      keepalive: leaving && new Blob([body]).size < 60_000,
    }).catch(() => null);
    if (!r?.ok) return ((await r?.json().catch(() => null))?.error as string | undefined) ?? "אין חיבור לשרת — השינויים שמורים במכשיר וישלחו בפעם הבאה";
    clearLocal(p);
    const { savedAt, other } = (await r.json().catch(() => ({}))) as { savedAt?: string; other?: PageView };
    if (savedAt) {
      // What is written from here on is based on this save.
      setPages((ps) => ps.map((x) => (x.id === p.id ? { ...x, updatedAt: savedAt } : x)));
      const newer = unsaved.current.get(p.id);
      if (newer && newer !== p) unsaved.current.set(p.id, { ...newer, updatedAt: savedAt });
    }
    if (other) {
      setPages((ps) => (ps.some((x) => x.id === other.id) ? ps : [...ps, other]));
      toast({ tone: "info", title: "הדף נערך גם במכשיר אחר", body: "שום דבר לא נמחק: הגרסה השנייה נוספה כדף נפרד בסוף המחברת." });
    }
    return null;
  }, [toast]);

  /** Sends everything unsaved. True when the server has it all. */
  const flush = useCallback(
    async (leaving = false, quiet = false) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      if (!unsaved.current.size) return true;
      setState("saving");
      let error: string | null = null;
      await Promise.all(
        [...unsaved.current.values()].map(async (p) => {
          const e = await send(p, leaving);
          // Changed again (or deleted) meanwhile: this result is no longer about what is on the page.
          if (unsaved.current.get(p.id) !== p) return;
          if (e) error = e;
          else unsaved.current.delete(p.id);
        }),
      );
      setState(error ? "error" : unsaved.current.size ? "dirty" : "saved");
      if (error && !leaving && !quiet) toast({ tone: "error", title: "לא נשמר בשרת", body: error });
      return unsaved.current.size === 0;
    },
    [send, toast],
  );

  const hasUnsaved = useCallback(() => unsaved.current.size > 0, []);
  const guard = useLeaveGuard(hasUnsaved);

  const edit = (patch: Partial<PageView>) => {
    const next = { ...page, ...patch };
    setPages((ps) => ps.map((p, k) => (k === i ? next : p)));
    unsaved.current.set(next.id, next);
    keepLocal(next);
    setState("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 500);
  };

  /**
   * On opening: the pages handed over by the router can be an old copy (the Back button and the
   * router cache show the page as it was), so the latest pages are loaded from the server. Then any
   * change kept on this device that the server doesn't have yet (closed too fast, no connection) is
   * restored and saved.
   */
  const [synced, setSynced] = useState(0);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const r = await fetch(`/api/notebooks/${id}/pages`, { cache: "no-store" }).catch(() => null);
      const server: PageView[] | null = r?.ok ? ((await r.json()) as { pages: PageView[] }).pages : null;
      if (!alive) return;
      const base = server?.length ? server : initialPages;
      const restored: PageView[] = [];
      const merged = base.map((p) => {
        const d = readLocal(p.id);
        if (d && d.at > new Date(p.updatedAt).getTime() && (d.title !== p.title || d.content !== p.content)) {
          const q = { ...p, title: d.title, content: d.content, updatedAt: d.base ?? p.updatedAt };
          if (!unsaved.current.has(p.id)) restored.push(q);
          return q;
        }
        return p;
      });
      // Typing that started before this finished wins over what was loaded.
      const typing = unsaved.current.size > 0;
      setPages(merged.map((p) => unsaved.current.get(p.id) ?? p));
      setI((k) => {
        const cur = pages[k]?.id;
        const at = merged.findIndex((p) => p.id === cur);
        return at >= 0 ? at : Math.min(k, merged.length - 1);
      });
      // Re-open the editor only if the page on screen really changed (keeps the cursor otherwise).
      const shown = initialPages[i]?.id;
      const before = initialPages.find((p) => p.id === shown);
      const after = merged.find((p) => p.id === shown);
      if (!typing && before && after && (before.content !== after.content || before.title !== after.title)) setSynced((n) => n + 1);
      if (!restored.length) return;
      for (const p of restored) unsaved.current.set(p.id, p);
      if (await flush()) toast({ tone: "success", title: "שינויים אחרונים שוחזרו ונשמרו" });
    })();
    return () => {
      alive = false;
    };
    // Only on opening the notebook.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Leaving: another page in the app, another app, closing the tab.
  useEffect(() => {
    const hide = () => document.visibilityState === "hidden" && void flush(true);
    const leave = () => void flush(true);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", leave);
    window.addEventListener("beforeunload", leave);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("beforeunload", leave);
      void flush(true);
    };
  }, [flush]);

  // Back to this tab after a while: what was written meanwhile on another device is loaded.
  const shownPage = useRef(page);
  shownPage.current = page;
  useEffect(() => {
    let hiddenAt = 0;
    const back = async () => {
      if (document.visibilityState === "hidden") return void (hiddenAt = Date.now());
      if (!hiddenAt || Date.now() - hiddenAt < 5000 || unsaved.current.size) return;
      const r = await fetch(`/api/notebooks/${id}/pages`, { cache: "no-store" }).catch(() => null);
      const latest = r?.ok ? ((await r.json().catch(() => null)) as { pages: PageView[] } | null)?.pages : null;
      // Typing that started meanwhile stays as it is.
      if (!latest?.length || unsaved.current.size) return;
      const was = shownPage.current;
      const at = latest.findIndex((p) => p.id === was?.id);
      setPages(latest);
      setI((k) => (at >= 0 ? at : Math.min(k, latest.length - 1)));
      if (at >= 0 && (latest[at].content !== was.content || latest[at].title !== was.title)) setSynced((n) => n + 1);
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [id]);

  // Back online, or the server is back: what was not saved is sent without waiting for the next letter.
  useEffect(() => {
    const online = () => void flush();
    window.addEventListener("online", online);
    const again = state === "error" ? setInterval(() => navigator.onLine && void flush(false, true), 15_000) : null;
    return () => {
      window.removeEventListener("online", online);
      if (again) clearInterval(again);
    };
  }, [state, flush]);

  // With many pages, the tab of the open page is scrolled into view.
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = tabs.current;
    const tab = box?.querySelector<HTMLElement>("[aria-selected=true]");
    if (!box || !tab) return;
    const b = box.getBoundingClientRect();
    const t = tab.getBoundingClientRect();
    if (t.left < b.left || t.right > b.right) box.scrollBy({ left: t.left + t.width / 2 - (b.left + b.width / 2) });
  }, [i, pages.length]);

  // The page being left is saved in the background: what is unsaved is kept by page, so there is nothing to wait for.
  const go = (k: number) => {
    if (k < 0 || k >= pages.length || k === i) return;
    void flush();
    setI(k);
    window.scrollTo({ top: 0 });
  };

  const adding = useRef(false);
  const newPage = async () => {
    if (adding.current) return;
    adding.current = true;
    void flush();
    const r = await addPage({ notebookId: id }).catch(() => ({ ok: false as const, error: "אין חיבור. נסו שוב." }));
    adding.current = false;
    if (!r.ok) return toast({ tone: "error", title: r.error });
    setPages((ps) => [...ps, r.data]);
    setI(pages.length);
    setFresh(r.data.id);
  };

  /** Copies the page, or moves it one place, on the server and then here. */
  const arranging = useRef(false);
  const arrange = async (what: "copy" | 1 | -1) => {
    if (arranging.current) return;
    arranging.current = true;
    try {
      // The copy is made from what is saved.
      if (what === "copy" && !(await flush())) return;
      if (what === "copy") {
        const r = await duplicatePage({ id: page.id });
        if (!r.ok) return void toast({ tone: "error", title: r.error });
        setPages((ps) => ps.flatMap((p) => (p.id === page.id ? [p, r.data] : [p])));
        setI(i + 1);
        toast({ tone: "success", title: "הדף שוכפל" });
        window.scrollTo({ top: 0 });
      } else {
        const r = await movePage({ id: page.id, step: what });
        if (!r.ok) return void toast({ tone: "error", title: r.error });
        if (!r.data.moved) return;
        setPages((ps) => {
          const next = ps.filter((p) => p.id !== page.id);
          next.splice(i + what, 0, ps.find((p) => p.id === page.id)!);
          return next;
        });
        setI(i + what);
      }
    } catch {
      toast({ tone: "error", title: "אין חיבור. נסו שוב." });
    } finally {
      arranging.current = false;
    }
  };

  const removePage = async () => {
    const empty = !page.title.trim() && !contentToText(page.content);
    if (!empty && !confirm(pages.length > 1 ? "למחוק את הדף הזה?" : "זה הדף היחיד — לנקות אותו?")) return;
    if (timer.current) clearTimeout(timer.current);
    const pending = unsaved.current.get(page.id);
    unsaved.current.delete(page.id);
    const r = await deletePage({ id: page.id }).catch(() => ({ ok: false as const, error: "אין חיבור. נסו שוב." }));
    if (!r.ok) {
      // Still here: its last changes still have to be saved.
      if (pending && !unsaved.current.has(page.id)) unsaved.current.set(page.id, pending);
      void flush();
      return toast({ tone: "error", title: r.error });
    }
    try {
      localStorage.removeItem(localKey(page.id));
    } catch {}
    setCleared((n) => n + 1);
    if (r.data.emptied) setPages((ps) => ps.map((p, k) => (k === i ? { ...p, title: "", content: "" } : p)));
    else {
      setPages((ps) => ps.filter((_, k) => k !== i));
      setI((k) => Math.max(0, k - 1));
    }
    setState(unsaved.current.size ? "dirty" : "saved");
  };

  const removeNotebook = async () => {
    if (!confirm(`למחוק את המחברת "${c.title}" על כל הדפים שלה? אי אפשר לשחזר.`)) return;
    const r = await deleteNotebook({ id }).catch(() => ({ ok: false as const, error: "אין חיבור. נסו שוב." }));
    if (!r.ok) return toast({ tone: "error", title: r.error });
    // Nothing left to save: the pages are gone.
    if (timer.current) clearTimeout(timer.current);
    unsaved.current.clear();
    router.push("/notebooks");
  };

  const plain = contentToText(page.content);
  // List marks, table lines and dividers are not words.
  const words = plain.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

  /** Sends this page to the AI tutor with a request (the tutor page reads it from sessionStorage). */
  const askTutor = async (request: string) => {
    await flush();
    const text = `${page.title.trim() ? `"${page.title.trim()}"\n` : ""}${plain}`.slice(0, 6000);
    try {
      sessionStorage.setItem("lumen:ask", `זה דף מהמחברת שלי ב${c.title}:\n"""\n${text}\n"""\n\n${request}`);
    } catch {}
    guard.push("/tutor?ask=1");
  };
  // The ruled lines start where the writing does, so a taller toolbar never moves them off the text.
  const bodyClass = cn("pt-[calc(var(--lh)*1)] pb-[calc(var(--lh)*2)] pe-4 sm:pe-8", c.paper === "lines" ? "ps-14" : "ps-4 sm:ps-8", c.paper !== "blank" && `paper-${c.paper}`);
  const canAsk = plain.length >= 15;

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
        <Button variant="ghost" size="sm" onClick={() => setSubmitting(Math.round(paper.current?.clientWidth ?? 766))}>
          <Send className="h-4 w-4" /> הגשה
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
        <div className="scrollbar-thin -mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-1 print:hidden" role="tablist" aria-label="דפים" ref={tabs}>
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
        <article ref={paper} className={cn("paper relative overflow-clip rounded-xl rounded-r-sm border border-border shadow-[var(--shadow-lg)]")}>
          <RichPage
            key={`${page.id}:${synced}:${cleared}`}
            notebookId={id}
            content={page.content}
            onChange={(html) => edit({ content: html })}
            className={SIZES[size]}
            bodyClassName={bodyClass}
            autoFocus={fresh === page.id}
            before={
              <input
                value={page.title}
                onChange={(e) => edit({ title: e.target.value })}
                placeholder="כותרת"
                maxLength={120}
                aria-label="כותרת הדף"
                dir={page.title ? "auto" : "rtl"}
                className="block h-[calc(var(--lh)*2)] w-full border-0 bg-transparent text-2xl font-bold pt-[var(--lh)] leading-[var(--lh)] shadow-none outline-none focus:outline-none focus:ring-0 focus-visible:outline-none"
              />
            }
          />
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
        <Button variant="ghost" size="sm" onClick={() => void arrange("copy")}>
          <Copy className="h-4 w-4" /> שכפול הדף
        </Button>
        {pages.length > 1 && (
          <>
            <Button variant="ghost" size="sm" onClick={() => void arrange(-1)} disabled={i === 0}>
              <ArrowRight className="h-4 w-4" /> הזזה אחורה
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void arrange(1)} disabled={i === pages.length - 1}>
              הזזה קדימה <ArrowLeft className="h-4 w-4" />
            </Button>
          </>
        )}
        <Button variant="ghost" size="sm" onClick={removePage}>
          <Trash2 className="h-4 w-4" /> {pages.length > 1 ? "מחיקת הדף" : "ניקוי הדף"}
        </Button>
        <Button variant="ghost" size="sm" className="text-danger" onClick={removeNotebook}>
          <Trash2 className="h-4 w-4" /> מחיקת המחברת
        </Button>
      </div>

      <LeaveDialog open={guard.asking} state={state} onStay={guard.stay} onLeave={guard.leave} onSave={() => flush()} />

      {submitting && (
        <SubmitDialog
          onClose={() => setSubmitting(null)}
          notebook={c.title}
          pages={pages}
          current={page.id}
          look={{ width: submitting, paper: c.paper, textClass: SIZES[size], bodyClass }}
          googleClientId={googleClientId}
        />
      )}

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

/** Asked when leaving before the last changes reached the server. Saving goes on behind it. */
function LeaveDialog({ open, state, onStay, onLeave, onSave }: { open: boolean; state: SaveState; onStay: () => void; onLeave: () => void; onSave: () => Promise<boolean> }) {
  const [busy, setBusy] = useState(false);
  const saved = state === "saved";
  const saveAndLeave = async () => {
    setBusy(true);
    const ok = await onSave();
    setBusy(false);
    if (ok) onLeave();
  };
  return (
    <Modal open={open} onClose={onStay} title="לצאת מהמחברת?" size="sm">
      <p className="text-sm leading-relaxed" role="status">
        {saved
          ? "בינתיים הכול נשמר. אפשר לצאת."
          : state === "error"
            ? "השינויים האחרונים לא נשמרו בשרת. הם שמורים רק במכשיר הזה, וישוחזרו כשתפתחו בו שוב את המחברת. בטוח שרוצים לצאת?"
            : "השינויים האחרונים עוד לא נשמרו. בטוח שרוצים לצאת?"}
      </p>
      <div className="mt-5 flex flex-col gap-2">
        {saved ? (
          <Button onClick={onLeave}>יציאה</Button>
        ) : (
          <>
            <Button onClick={saveAndLeave} loading={busy}>{state === "error" ? "לנסות לשמור שוב ולצאת" : "לשמור ולצאת"}</Button>
            <Button variant="ghost" className="text-danger" onClick={onLeave}>לצאת בכל זאת</Button>
          </>
        )}
        <Button variant="outline" onClick={onStay}>להישאר במחברת</Button>
      </div>
    </Modal>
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
