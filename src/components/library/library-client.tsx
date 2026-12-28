"use client";
import { useDismiss } from "@/lib/use-dismiss";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BookOpen, FileText, Folder, FolderPlus, Link2, MessageCircle, NotebookPen, Plus, Search, Trash2, Upload, Video, Pencil, LayoutPanelLeft, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Badge, EmptyState } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { createFolder, deleteFolder, renameFolder } from "@/server/actions/library";
import { ImportModal, MaterialEditor, TYPE_LABEL, type MaterialDraft, type Opt } from "./material-editor";

export type MaterialRow = { id: string; type: string; title: string; preview: string; subjectName: string | null; topicName: string | null; folderId: string | null; origin: string; updatedAt: string; sourceUrl: string | null };

const TYPE_ICON: Record<string, typeof FileText> = {
  lesson: BookOpen,
  summary: FileText,
  note: NotebookPen,
  cornell: LayoutPanelLeft,
  video: Video,
  link: Link2,
  conversation: MessageCircle,
  research: Sparkles,
  document: FileText,
};

export function LibraryClient({ items, folders, subjects, topics, exams, aiReady, counts }: { items: MaterialRow[]; folders: Opt[]; subjects: Opt[]; topics: Opt[]; exams: Opt[]; aiReady: boolean; counts: Record<string, number> }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const toast = useToast();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [editing, setEditing] = useState<MaterialDraft | null>(null);
  const [importing, setImporting] = useState(false);
  const [menu, setMenu] = useState(false);
  const folder = sp.get("folder") ?? "";
  // Going back changes the search in the address: the box follows it.
  const urlQ = sp.get("q") ?? "";
  const [seenQ, setSeenQ] = useState(urlQ);
  if (urlQ !== seenQ) {
    setSeenQ(urlQ);
    setQ(urlQ);
  }
  const menuRef = useDismiss<HTMLDivElement>(menu, () => setMenu(false));

  const setParam = (k: string, v: string) => {
    const p = new URLSearchParams(sp.toString());
    if (v) p.set(k, v);
    else p.delete(k);
    router.push(`${pathname}?${p.toString()}`);
  };

  const blank = (type: MaterialDraft["type"]): MaterialDraft => ({ type, title: "", content: "", sourceUrl: "", subjectId: sp.get("subject") || null, topicId: null, examId: null, folderId: folder && folder !== "none" ? folder : null });

  const newFolder = async () => {
    const name = prompt("שם התיקייה");
    if (!name?.trim()) return;
    const r = await createFolder({ name });
    if (!r.ok) toast({ tone: "error", title: r.error });
    router.refresh();
  };
  const rename = async (f: Opt) => {
    const name = prompt("שם חדש", f.name);
    if (!name?.trim()) return;
    const r = await renameFolder({ id: f.id, name });
    if (!r.ok) return toast({ tone: "error", title: r.error });
    router.refresh();
  };
  const removeFolder = async (f: Opt) => {
    if (!confirm(`למחוק את התיקייה "${f.name}"? החומרים עצמם לא יימחקו.`)) return;
    const r = await deleteFolder({ id: f.id });
    if (!r.ok) return toast({ tone: "error", title: r.error });
    if (folder === f.id) setParam("folder", "");
    router.refresh();
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
      <aside aria-label="תיקיות וסינון" className="card p-3 h-fit">
        <div className="flex items-center justify-between px-2 mb-1">
          <span className="text-sm font-semibold">תיקיות</span>
          <button onClick={newFolder} className="p-1 text-fg-muted hover:text-primary" aria-label="תיקייה חדשה">
            <FolderPlus className="h-4 w-4" />
          </button>
        </div>
        <ul className="space-y-0.5 text-sm">
          {[{ id: "", name: "הכל" }, { id: "none", name: "ללא תיקייה" }].map((f) => (
            <li key={f.id || "all"}>
              <button onClick={() => setParam("folder", f.id)} className={cn("w-full rounded-lg px-2.5 py-1.5 text-start", folder === f.id ? "bg-primary-soft text-primary" : "hover:bg-subtle")}>
                {f.name}
              </button>
            </li>
          ))}
          {folders.map((f) => (
            <li key={f.id} className={cn("group flex items-center rounded-lg", folder === f.id ? "bg-primary-soft text-primary" : "hover:bg-subtle")}>
              <button onClick={() => setParam("folder", f.id)} className="flex flex-1 items-center gap-2 truncate px-2.5 py-1.5 text-start">
                <Folder className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{f.name}</span>
                <span className="ms-auto text-xs text-fg-subtle">{counts[f.id] ?? 0}</span>
              </button>
              <button onClick={() => rename(f)} className="p-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:p-2 [@media(hover:none)]:opacity-100" aria-label={`שינוי השם של ${f.name}`}>
                <Pencil className="h-3 w-3" />
              </button>
              <button onClick={() => removeFolder(f)} className="p-1 pe-2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:p-2 [@media(hover:none)]:opacity-100 hover:text-danger" aria-label={`מחיקת התיקייה ${f.name}`}>
                <Trash2 className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <div className="space-y-4 min-w-0">
        <div className="card p-3 flex flex-col gap-2 sm:flex-row">
          <form
            className="relative flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              setParam("q", q);
            }}
          >
            <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש בכל הספרייה (כותרות ותוכן)…" className="ps-9" aria-label="חיפוש" />
          </form>
          <div className="flex gap-2">
            <Select value={sp.get("type") ?? ""} onChange={(e) => setParam("type", e.target.value)} className="w-auto" aria-label="סוג">
              <option value="">כל הסוגים</option>
              {Object.entries(TYPE_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Select>
            <Select value={sp.get("subject") ?? ""} onChange={(e) => setParam("subject", e.target.value)} className="w-auto" aria-label="מקצוע">
              <option value="">כל המקצועות</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <div className="relative" ref={menuRef}>
              <Button onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
                <Plus className="h-4 w-4" /> חדש
              </Button>
              {menu && (
                <div className="absolute end-0 z-20 mt-1 w-48 card p-1 shadow-[var(--shadow-lg)]">
                  {(
                    [
                      ["note", NotebookPen, "הערה / סיכום"],
                      ["cornell", LayoutPanelLeft, "סיכום קורנל"],
                      ["video", Video, "סרטון"],
                      ["link", Link2, "קישור"],
                    ] as const
                  ).map(([t, Icon, label]) => (
                    <button key={t} onClick={() => (setMenu(false), setEditing(blank(t)))} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-subtle">
                      <Icon className="h-4 w-4" /> {label}
                    </button>
                  ))}
                  <button onClick={() => (setMenu(false), setImporting(true))} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-subtle">
                    <Upload className="h-4 w-4" /> ייבוא מסמך
                  </button>
                  <Link href="/research" className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-subtle">
                    <Sparkles className="h-4 w-4" /> שיעור ממרכז המחקר
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={<BookOpen className="h-6 w-6" />}
              title={sp.toString() ? "לא נמצאו חומרים" : "הספרייה ריקה"}
              description={sp.toString() ? "נסו חיפוש או סינון אחר." : "כאן נשמרים שיעורים, סיכומים, סרטונים, שיחות עם המורה ומחקרים — מסודרים לפי מקצוע ונושא."}
              action={!sp.toString() && <Button onClick={() => setEditing(blank("note"))}>יצירת סיכום ראשון</Button>}
            />
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((m) => {
              const Icon = TYPE_ICON[m.type] ?? FileText;
              return (
                <Link key={m.id} href={`/library/${m.id}`} className="card p-4 flex flex-col transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]">
                  <div className="flex items-center gap-2">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary-soft text-primary">
                      <Icon className="h-4 w-4" />
                    </span>
                    <Badge>{TYPE_LABEL[m.type] ?? m.type}</Badge>
                    {m.origin !== "user" && <Badge tone="accent">{m.origin === "research" ? "מחקר" : "AI"}</Badge>}
                  </div>
                  <h3 className="mt-3 font-semibold line-clamp-2" dir="auto">
                    {m.title}
                  </h3>
                  <p className="mt-1 text-xs text-fg-muted line-clamp-3 flex-1" dir="auto">
                    {m.preview}
                  </p>
                  <div className="mt-3 text-[11px] text-fg-subtle">
                    {[m.subjectName, m.topicName].filter(Boolean).join(" · ")}
                    {(m.subjectName || m.topicName) && " · "}
                    {new Date(m.updatedAt).toLocaleDateString("he-IL", { day: "numeric", month: "short" })}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
      {editing && <MaterialEditor initial={editing} subjects={subjects} topics={topics} exams={exams} folders={folders} onClose={() => setEditing(null)} />}
      {importing && <ImportModal subjects={subjects} topics={topics} folders={folders} aiReady={aiReady} onClose={() => setImporting(false)} />}
    </div>
  );
}
