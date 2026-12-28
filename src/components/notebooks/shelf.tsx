"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { Input } from "@/components/ui/form";
import { daysBetween, localDateISO } from "@/lib/dates";
import { coverOf } from "@/lib/notebooks";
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
        {notebooks.map((n) => (
          <Link key={n.id} href={`/notebooks/${n.id}`} onNavigate={() => fallback(`/notebooks/${n.id}`)} className="group block rounded-2xl outline-none focus-visible:ring-4 focus-visible:ring-[var(--ring)]">
            <NotebookCover title={n.title} subtitle={n.subtitle} color={n.color} emoji={n.emoji} className="transition duration-200 group-hover:-translate-y-1.5 group-hover:-rotate-1" />
            <div className="mt-3 px-1 text-sm">
              <div className="truncate font-semibold">{n.title}</div>
              <div className="text-xs text-fg-muted">
                {n.pages} {n.pages === 1 ? "דף" : "דפים"} · {ago(n.updatedAt)}
              </div>
            </div>
          </Link>
        ))}
      </div>
      {notebooks.length === 0 && <p className="mt-6 text-sm text-fg-muted">עוד אין מחברות. בחרו מקצוע וצבע — ומתחילים לכתוב.</p>}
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
