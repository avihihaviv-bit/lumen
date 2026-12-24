"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { NotebookCover } from "./cover";
import { CoverForm, type SubjectOption } from "./cover-form";

export type ShelfItem = { id: string; title: string; subtitle: string; color: string; emoji: string; pages: number; updatedAt: string };

function ago(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return d <= 0 ? "היום" : d === 1 ? "אתמול" : `לפני ${d} ימים`;
}

/** The shelf: every notebook as a cover, and a "new notebook" spot that opens the cover designer. */
export function Shelf({ notebooks, subjects }: { notebooks: ShelfItem[]; subjects: SubjectOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const used = new Set(notebooks.map((n) => n.title));
  const suggestions = subjects.filter((s) => !used.has(s.name));

  return (
    <>
      <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border-strong text-fg-muted transition hover:border-primary hover:bg-primary-soft hover:text-primary"
        >
          <span className="grid h-12 w-12 place-items-center rounded-full bg-subtle transition group-hover:bg-primary group-hover:text-white">
            <Plus className="h-6 w-6" />
          </span>
          <span className="font-semibold">מחברת חדשה</span>
        </button>
        {notebooks.map((n) => (
          <Link key={n.id} href={`/notebooks/${n.id}`} className="group block rounded-2xl outline-none focus-visible:ring-4 focus-visible:ring-[var(--ring)]">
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
          subjects={suggestions.length ? suggestions : subjects}
          onSaved={(id) => {
            setOpen(false);
            router.push(`/notebooks/${id}`);
          }}
        />
      )}
    </>
  );
}
