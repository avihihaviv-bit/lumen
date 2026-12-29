"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Download, ExternalLink, FileText, Send, Share2 } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { loadGoogle, saveToDrive } from "@/lib/google-drive";
import { wellFormed } from "@/lib/filename";
import type { SheetLook } from "./page-pdf";

type Page = { id: string; title: string; content: string };
const CLASSROOM = "https://classroom.google.com/";
const DRIVE = "https://drive.google.com/drive/my-drive";

/** Handing in notebook pages: they become a PDF, which goes to Google Drive and from there to the assignment in Classroom. */
export function SubmitDialog({ onClose, notebook, pages, current, look, googleClientId }: { onClose: () => void; notebook: string; pages: Page[]; current: string; look: SheetLook; googleClientId: string | null }) {
  const [chosen, setChosen] = useState(() => new Set([current]));
  const [name, setName] = useState(() => {
    const t = pages.find((p) => p.id === current)?.title.trim();
    return t ? `${notebook} - ${t}` : notebook;
  });
  const [step, setStep] = useState<"choose" | "making" | "ready">("choose");
  const [done, setDone] = useState(0);
  const [pdf, setPdf] = useState<{ file: File; sheets: number; url: string } | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  /** Where the file went, which decides the next step that is shown. */
  const [sent, setSent] = useState<{ how: "drive" | "download" | "share"; link?: string } | null>(null);
  const gone = useRef(false);
  const url = useRef("");
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      if (url.current) URL.revokeObjectURL(url.current);
    };
  }, []);
  useEffect(() => {
    if (googleClientId) loadGoogle().catch(() => {});
  }, [googleClientId]);

  const picked = pages.filter((p) => chosen.has(p.id));
  const make = async () => {
    setError("");
    setDone(0);
    setStep("making");
    try {
      const { pagesToPdf } = await import("./page-pdf");
      const clean = wellFormed(name).replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+|\.+$/g, "") || notebook;
      const made = await pagesToPdf(picked, look, clean.slice(0, 120), setDone, () => gone.current);
      if (gone.current) return;
      url.current = URL.createObjectURL(made.file);
      setPdf({ ...made, url: url.current });
      setStep("ready");
    } catch (e) {
      if (gone.current) return;
      console.error(e);
      setError("הכנת הקובץ לא הצליחה. נסו שוב, או בחרו פחות דפים.");
      setStep("choose");
    }
  };
  const back = () => {
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = "";
    setPdf(null);
    setSent(null);
    setError("");
    setStep("choose");
  };
  const toDrive = async () => {
    if (!pdf || !googleClientId) return;
    setError("");
    setSaving(true);
    try {
      const { link } = await saveToDrive(googleClientId, pdf.file);
      setSent({ how: "drive", link });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const share = async () => {
    if (!pdf) return;
    setError("");
    try {
      await navigator.share({ files: [pdf.file], title: pdf.file.name });
      setSent({ how: "share" });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError("השיתוף לא נפתח. אפשר להוריד את הקובץ במקום.");
    }
  };
  // On phones and tablets the share menu has the Drive and Classroom apps in it.
  const canShare = !!pdf && matchMedia("(pointer: coarse)").matches && !!navigator.canShare?.({ files: [pdf.file] });

  return (
    <Modal open onClose={onClose} title="הגשה ל-Drive ול-Classroom">
      {error && (
        <p role="alert" className="mb-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      {step !== "ready" || !pdf ? (
        <>
          <p className="mb-3 text-sm text-fg-muted">בחרו מה להגיש. הדפים יהפכו לקובץ PDF אחד, כמו שהם נראים במחברת.</p>
          <fieldset disabled={step === "making"}>
            <legend className="mb-1 flex w-full items-center justify-between text-sm font-semibold">
              דפים להגשה
              {pages.length > 1 && (
                <button type="button" className="hit rounded px-1 text-sm font-medium text-primary hover:underline" onClick={() => setChosen(chosen.size === pages.length ? new Set([current]) : new Set(pages.map((p) => p.id)))}>
                  {chosen.size === pages.length ? "רק הדף הזה" : "כל הדפים"}
                </button>
              )}
            </legend>
            <ul className="scrollbar-thin max-h-56 overflow-y-auto rounded-xl border border-border">
              {pages.map((p, k) => (
                <li key={p.id} className="border-b border-border last:border-0">
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-subtle">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--primary)]"
                      checked={chosen.has(p.id)}
                      onChange={(e) => {
                        const next = new Set(chosen);
                        if (e.target.checked) next.add(p.id);
                        else next.delete(p.id);
                        setChosen(next);
                      }}
                    />
                    <span className="min-w-0 flex-1 truncate">{p.title.trim() || `דף ${k + 1}`}</span>
                    {p.id === current && <span className="text-xs text-fg-muted">הדף הפתוח</span>}
                  </label>
                </li>
              ))}
            </ul>
            <label className="mt-4 block text-sm font-semibold">
              שם הקובץ
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} dir="auto" className="mt-1 h-10 w-full rounded-lg border border-border bg-elevated px-3 text-base font-normal" />
            </label>
          </fieldset>
          <div className="mt-5 flex justify-end">
            <Button onClick={make} loading={step === "making"} disabled={!picked.length}>
              {step === "making" ? (
                <span role="status">{picked.length > 1 ? `מכין דף ${done + 1} מתוך ${picked.length}…` : "מכין את הקובץ…"}</span>
              ) : (
                <>
                  <FileText className="h-4 w-4" /> הכנת הקובץ
                </>
              )}
            </Button>
          </div>
        </>
      ) : (
        <>
          <a href={pdf.url} target="_blank" rel="noopener" className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm hover:border-primary">
            <FileText className="h-8 w-8 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold" dir="auto">
                {pdf.file.name}
              </span>
              <span className="text-fg-muted">
                {pdf.sheets === 1 ? "עמוד אחד" : `${pdf.sheets} עמודים`} · {pdf.file.size < 1e6 ? `${Math.ceil(pdf.file.size / 1000)}KB` : `${(pdf.file.size / 1e6).toFixed(1)}MB`} · לחיצה פותחת לבדיקה
              </span>
            </span>
          </a>

          <h3 className="mb-2 mt-5 text-sm font-semibold">1. שמירת הקובץ{googleClientId || canShare ? " ב-Drive" : ""}</h3>
          <div className="flex flex-wrap gap-2">
            {googleClientId && (
              <Button onClick={toDrive} loading={saving} disabled={sent?.how === "drive"}>
                {sent?.how === "drive" ? <Check className="h-4 w-4" /> : <Send className="h-4 w-4" />} {sent?.how === "drive" ? "נשמר ב-Drive" : "שמירה ב-Google Drive"}
              </Button>
            )}
            {canShare && (
              <Button variant={googleClientId ? "outline" : "primary"} onClick={share}>
                <Share2 className="h-4 w-4" /> שליחה ל-Drive או ל-Classroom
              </Button>
            )}
            <a href={pdf.url} download={pdf.file.name} onClick={() => setSent((s) => s ?? { how: "download" })} className={buttonClass(googleClientId || canShare ? "outline" : "primary")}>
              <Download className="h-4 w-4" /> הורדת ה-PDF
            </a>
            {sent?.how === "drive" && sent.link && (
              <a href={sent.link} target="_blank" rel="noopener noreferrer" className={buttonClass("ghost")}>
                <ExternalLink className="h-4 w-4" /> פתיחה ב-Drive
              </a>
            )}
            {!googleClientId && !canShare && (
              <a href={DRIVE} target="_blank" rel="noopener noreferrer" className={buttonClass("outline")}>
                <ExternalLink className="h-4 w-4" /> פתיחת Google Drive
              </a>
            )}
          </div>
          {!googleClientId && !canShare && <p className="mt-2 text-sm text-fg-muted">מורידים, ואז גוררים את הקובץ לחלון של Drive. אפשר גם לדלג על זה: קובץ שמצרפים ב-Classroom מהמחשב נשמר ב-Drive לבד.</p>}

          <h3 className="mb-2 mt-5 text-sm font-semibold">2. הגשה ב-Classroom</h3>
          <a href={CLASSROOM} target="_blank" rel="noopener noreferrer" className={buttonClass(sent ? "primary" : "outline")}>
            <ExternalLink className="h-4 w-4" /> פתיחת Classroom
          </a>
          <ol className="mt-3 list-decimal space-y-1 ps-5 text-sm text-fg-muted">
            <li>פותחים את המטלה.</li>
            <li>
              לוחצים על &quot;הוספה או יצירה&quot; ובוחרים {sent?.how === "download" ? "\"קובץ\" (מהמחשב)" : "\"Google Drive\", ואת הקובץ שנשמר"}.
            </li>
            <li>לוחצים על &quot;הגשה&quot;. את הלחיצה הזאת Google מאפשרת רק בתוך Classroom.</li>
          </ol>
          <div className="mt-5 flex justify-between">
            <Button variant="ghost" onClick={back}>
              חזרה לבחירת דפים
            </Button>
            <Button variant="ghost" onClick={onClose}>
              סגירה
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}
