"use client";
import { useEffect, useState } from "react";
import { CloudOff, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { allBooks, allDrafts, getBook, mergeDrafts, owner, type StoredBook } from "@/lib/notebook-store";
import { NotebookCover } from "./cover";
import type { CoverValues } from "./cover-form";
import { NotebookEditor } from "./editor";

type Book = StoredBook<CoverValues>;

/** The notebooks kept on this device: open, read and write without internet. */
export function OfflineNotebooks() {
  const [want, setWant] = useState<{ nb: string | null; p?: string } | null>(null);
  const [book, setBook] = useState<Book | null>(null);
  const [books, setBooks] = useState<Book[] | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const nb = q.get("nb");
    void (async () => {
      const [b, drafts] = await Promise.all([nb ? getBook<CoverValues>(nb) : undefined, allDrafts()]);
      if (b && b.uid === owner()) setBook({ ...b, pages: mergeDrafts(b.pages, drafts, b.id).pages });
      else setBooks((await allBooks<CoverValues>()).sort((x, y) => y.at - x.at));
      setWant({ nb, p: q.get("p") ?? undefined });
    })();
  }, []);

  const [online, setOnline] = useState(false);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const site = () => location.replace(book ? `/notebooks/${book.id}` : want?.nb ? `/notebooks/${want.nb}` : "/notebooks");
  // On the list nothing is being written, so the site opens by itself.
  const list = !!books;
  useEffect(() => {
    if (!list) return;
    const back = () => location.replace("/notebooks");
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [list]);

  if (!want) return null;
  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-warning/40 bg-warning-soft px-4 py-3 text-sm print:hidden" role="status">
        <CloudOff className="h-5 w-5 shrink-0 text-warning" />
        <p className="min-w-0 flex-1">
          {book && online ? "האינטרנט חזר. מה שכתבת נשלח לשרת, ואפשר לחזור לאתר המלא." : book ? "המחברת נפתחה מהמכשיר, בלי אינטרנט. אפשר לכתוב כרגיל: הכול נשמר כאן ויישלח לבד כשהחיבור יחזור." : "אין חיבור לאתר כרגע. המחברות שלמטה שמורות במכשיר, ואפשר לכתוב בהן."}
        </p>
        <Button size="sm" variant="outline" onClick={site}>
          <RefreshCw className="h-4 w-4" /> לאתר המלא
        </Button>
      </div>
      {book ? (
        <NotebookEditor id={book.id} cover={book.cover} pages={book.pages} subjects={[]} startPage={want.p} offline />
      ) : (
        <>
          <h1 className="mb-4 text-2xl font-bold">מחברות</h1>
          {want.nb && <p className="mb-4 text-sm text-fg-muted">המחברת הזאת עוד לא נשמרה במכשיר. היא תישמר בפעם הבאה שהאתר ייפתח עם אינטרנט.</p>}
          {books?.length ? (
            <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
              {books.map((b) => (
                <li key={b.id}>
                  {/* A plain link: without internet only the browser itself can open the next page. */}
                  <a href={`/offline?nb=${b.id}`} className="block" aria-label={`${b.cover.title}, ${b.pages.length} דפים`}>
                    <NotebookCover title={b.cover.title} subtitle={b.cover.subtitle} color={b.cover.color} emoji={b.cover.emoji} />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<CloudOff className="h-6 w-6" />} title="אין עדיין מחברות במכשיר" description="אחרי שהאתר ייפתח פעם אחת עם אינטרנט, המחברות יישמרו כאן ויהיו זמינות גם בלי חיבור." />
          )}
        </>
      )}
    </main>
  );
}
