"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { daysBetween, localDateISO } from "@/lib/dates";
import { coverOf } from "@/lib/notebooks";
import { deleteNotebook } from "@/server/actions/notebooks";
import { dropBook } from "@/lib/notebook-store";
import { NotebookCover } from "./cover";
import { useNavFallback } from "./use-nav-fallback";
import { CoverForm, type SubjectOption } from "./cover-form";

export type SearchHit = { notebookId: string; pageId: string; notebook: string; color: string; title: string; snippet: string };
export type ShelfItem = { id: string; title: string; subtitle: string; color: string; emoji: string; pages: number; updatedAt: string };

/** By calendar days, so something from last night is "אתמול" also this morning. */
function ago(iso: string) {
  const d = daysBetween(localDateISO(new Date(iso)), localDateISO());
  return d <= 0 ? "היום" : d === 1 ? "אתמול" : d === 2 ? "שלשום" : `לפני ${d} ימים`;
}

/** The shelf: every notebook as a cover, and a "new notebook" spot that opens the cover designer. */
export function Shelf({ notebooks, subjects, query, results }: { notebooks: ShelfItem[]; subjects: SubjectOption[]; query: string; results?: SearchHit[] }) {
  const router = useRouter();
  const fallback = useNavFallback();
  const [open, setOpen] = useState(false);
  const toast = useToast();
  /** The notebook the user is asked about before it is deleted. */
  const [doomed, setDoomed] = useState<ShelfItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [gone, setGone] = useState<string[]>([]);
  const remove = async () => {
    if (!doomed || deleting) return;
    setDeleting(true);
    const r = await deleteNotebook({ id: doomed.id }).catch(() => ({ ok: false as const, error: "אין חיבור. נסו שוב." }));
    setDeleting(false);
    if (!r.ok) return toast({ tone: "error", title: "המחברת לא נמחקה", body: r.error });
    void dropBook(doomed.id);
    setGone((g) => [...g, doomed.id]);
    setDoomed(null);
    toast({ tone: "success", title: `המחברת "${doomed.title}" נמחקה` });
    router.refresh();
  };
  const shown = notebooks.filter((n) => !gone.includes(n.id));

  return (
    <>
      {notebooks.length > 0 && (
        <form action="/notebooks" role="search" className="mb-6 flex max-w-md items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-fg-subtle" />
            <Input name="q" defaultValue={query} placeholder="חיפוש בכל המחברות…" aria-label="חיפוש בכל המחברות" className="ps-9" type="search" />
          </div>
          {query && (
            <Link href="/notebooks" className="text-sm text-primary hover:underline">
              ניקוי
            </Link>
          )}
        </form>
      )}
      {results && (
        <section className="mb-8" aria-live="polite">
          <h2 className="mb-3 text-sm font-semibold">
            {results.length === 0 ? `לא נמצא "${query}" במחברות` : results.length === 1 ? `נמצא דף אחד עם "${query}"` : `נמצאו ${results.length} דפים עם "${query}"`}
          </h2>
          <ul className="space-y-2">
            {results.map((r) => (
              <li key={r.pageId}>
                <Link href={`/notebooks/${r.notebookId}?p=${r.pageId}`} onNavigate={() => fallback(`/notebooks/${r.notebookId}?p=${r.pageId}`)} className="card flex gap-3 p-3 transition hover:border-primary">
                  <span className="mt-0.5 h-10 w-2 shrink-0 rounded-full" style={{ background: coverOf(r.color).from }} aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      {r.notebook} · {r.title}
                    </span>
                    <span className="block truncate text-sm text-fg-muted" dir="auto">
                      <Highlight text={r.snippet} q={query} />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          className="group flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border-strong text-fg-muted transition hover:border-primary hover:bg-primary-soft hover:text-primary"
        >
          <span className="grid h-12 w-12 place-items-center rounded-full bg-subtle transition group-hover:bg-primary group-hover:text-white">
            <Plus className="h-6 w-6" />
          </span>
          <span className="font-semibold">מחברת חדשה</span>
        </button>
        {shown.map((n) => (
          <div key={n.id} className="relative">
          <Link href={`/notebooks/${n.id}`} onNavigate={() => fallback(`/notebooks/${n.id}`)} className="group block rounded-2xl outline-none focus-visible:ring-4 focus-visible:ring-[var(--ring)]">
            <NotebookCover title={n.title} subtitle={n.subtitle} color={n.color} emoji={n.emoji} className="transition duration-200 group-hover:-translate-y-1.5 group-hover:-rotate-1" />
            <div className="mt-3 pe-10 ps-1 text-sm">
              <div className="truncate font-semibold">{n.title}</div>
              <div className="text-xs text-fg-muted">
                {n.pages} {n.pages === 1 ? "דף" : "דפים"} · {ago(n.updatedAt)}
              </div>
            </div>
          </Link>
            <button
              type="button"
              onClick={() => setDoomed(n)}
              aria-label={`מחיקת המחברת ${n.title}`}
              title="מחיקת המחברת"
              className="hit absolute bottom-0 end-0 grid h-9 w-9 place-items-center rounded-lg text-fg-muted transition hover:bg-danger-soft hover:text-danger"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      {shown.length === 0 && <p className="mt-6 text-sm text-fg-muted">עוד אין מחברות. בחרו מקצוע וצבע — ומתחילים לכתוב.</p>}
      {doomed && (
        <Modal open onClose={() => !deleting && setDoomed(null)} title={`למחוק את "${doomed.title}"?`}>
          <p className="text-sm text-fg-muted">{doomed.pages > 1 ? `המחברת וכל ${doomed.pages} הדפים שבה יימחקו` : "המחברת והדף שבה יימחקו"}, ואי אפשר לשחזר אותם.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDoomed(null)} disabled={deleting}>
              ביטול
            </Button>
            <Button variant="danger" onClick={remove} loading={deleting}>
              <Trash2 className="h-4 w-4" /> מחיקת המחברת
            </Button>
          </div>
        </Modal>
      )}
      {open && (
        <CoverForm
          open
          onClose={() => setOpen(false)}
          subjects={subjects}
          onSaved={(id) => {
            setOpen(false);
            router.push(`/notebooks/${id}`);
          }}
        />
      )}
    </>
  );
}

function Highlight({ text, q }: { text: string; q: string }) {
  const k = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (k < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, k)}
      <mark className="rounded bg-warning-soft px-0.5 text-fg">{text.slice(k, k + q.length)}</mark>
      {text.slice(k + q.length)}
    </>
  );
}
