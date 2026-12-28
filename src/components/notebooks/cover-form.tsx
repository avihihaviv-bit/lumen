"use client";
import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { NOTEBOOK_COLORS, NOTEBOOK_COLOR_KEYS, NOTEBOOK_STICKERS, PAPERS, type NotebookColor, type Paper } from "@/lib/notebooks";
import { createNotebook, updateNotebook } from "@/server/actions/notebooks";
import { NotebookCover } from "./cover";
import { SCHOOL_SUBJECTS, sameSubject, schoolSubject } from "@/lib/school-subjects";

export type CoverValues = { title: string; subtitle: string; color: NotebookColor; emoji: string; paper: Paper; subjectId: string | null };
export type SubjectOption = { id: string; name: string; color: string };

/** Pick the subject (or type a name), the cover color, a sticker and the paper — with a live preview of the cover. */
export function CoverForm({
  open,
  onClose,
  subjects,
  initial,
  editId,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  subjects: SubjectOption[];
  initial?: CoverValues;
  editId?: string;
  onSaved: (id: string, v: CoverValues) => void;
}) {
  const toast = useToast();
  const [v, setV] = useState<CoverValues>(initial ?? { title: "", subtitle: "", color: "indigo", emoji: "", paper: "lines", subjectId: null });
  const [error, setError] = useState("");
  /** The sticker that was filled in with the subject. */
  const [autoEmoji, setAutoEmoji] = useState("");
  const [pending, start] = useTransition();
  const set = (p: Partial<CoverValues>) => setV((x) => ({ ...x, ...p }));

  // The student's subjects first, then every other school subject.
  const options: SubjectOption[] = [
    ...subjects,
    ...SCHOOL_SUBJECTS.filter((p) => !subjects.some((s) => sameSubject(s.name, p.name))).map((p) => ({ id: "", name: p.name, color: p.color })),
  ];
  const pickSubject = (s: SubjectOption) => {
    const color = (s.color in NOTEBOOK_COLORS ? s.color : v.color) as NotebookColor;
    // A sticker the student chose stays; one that came with another subject is replaced.
    const own = schoolSubject(s.name)?.emoji ?? "";
    const auto = (NOTEBOOK_STICKERS as readonly string[]).includes(own) ? own : "";
    set({ title: s.name, subjectId: s.id || null, color, emoji: v.emoji && v.emoji !== autoEmoji ? v.emoji : auto });
    setAutoEmoji(auto);
    setError("");
  };

  const submit = () =>
    start(async () => {
      if (!v.title.trim()) return setError("בחרו מקצוע או כתבו שם למחברת");
      const r = await (editId ? updateNotebook({ id: editId, ...v }) : createNotebook(v)).catch(() => ({ ok: false as const, error: "אין חיבור. נסו שוב.", fieldErrors: undefined }));
      if (!r.ok) return setError(r.fieldErrors?.title ?? r.error);
      toast({ tone: "success", title: editId ? "הכריכה עודכנה" : "המחברת מוכנה ✏️" });
      onSaved(editId ?? (r.data as { id: string }).id, v);
    });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editId ? "עריכת הכריכה" : "מחברת חדשה"}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            ביטול
          </Button>
          <Button onClick={submit} loading={pending}>
            {editId ? "שמירה" : "יצירת המחברת"}
          </Button>
        </>
      }
    >
      <div
        className="grid gap-6 sm:grid-cols-[1fr_11rem]"
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing || !(e.target instanceof HTMLInputElement) || pending) return;
          e.preventDefault();
          submit();
        }}
      >
        <div className="space-y-5">
          <section>
            <h3 className="mb-2 text-sm font-semibold">מה המקצוע?</h3>
            {options.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {options.map((s) => (
                  <button
                    key={s.id || s.name}
                    type="button"
                    onClick={() => pickSubject(s)}
                    aria-pressed={sameSubject(v.title, s.name)}
                    className={cn("rounded-full border px-3.5 py-2 text-sm font-medium transition sm:py-1.5", sameSubject(v.title, s.name) ? "border-primary bg-primary-soft text-primary" : "border-border hover:bg-subtle")}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            )}
            <Input
              value={v.title}
              onChange={(e) => {
                set({ title: e.target.value, subjectId: subjects.find((s) => s.name === e.target.value)?.id ?? null });
                setError("");
              }}
              placeholder="או כתבו שם אחר…"
              maxLength={60}
              aria-label="שם המחברת"
              aria-invalid={!!error}
            />
            {error && <p className="mt-1.5 text-sm text-danger">{error}</p>}
            <Input className="mt-2" value={v.subtitle} onChange={(e) => set({ subtitle: e.target.value })} placeholder="שורה שנייה (לא חובה) — למשל: סיכומים, שיעורי בית" maxLength={60} aria-label="שורה שנייה בכריכה" />
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold">צבע הכריכה</h3>
            <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="צבע הכריכה">
              {NOTEBOOK_COLOR_KEYS.map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={v.color === k}
                  aria-label={NOTEBOOK_COLORS[k].name}
                  title={NOTEBOOK_COLORS[k].name}
                  onClick={() => set({ color: k })}
                  className={cn("grid h-10 w-10 place-items-center rounded-full ring-offset-2 ring-offset-elevated transition hover:scale-110", v.color === k && "ring-2 ring-fg")}
                  style={{ background: `linear-gradient(150deg, ${NOTEBOOK_COLORS[k].from}, ${NOTEBOOK_COLORS[k].to})` }}
                >
                  {v.color === k && <Check className="h-5 w-5 text-white" />}
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold">מדבקה</h3>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="מדבקה">
              {NOTEBOOK_STICKERS.map((e) => (
                <button
                  key={e || "none"}
                  type="button"
                  role="radio"
                  aria-checked={v.emoji === e}
                  aria-label={e || "בלי מדבקה"}
                  onClick={() => set({ emoji: e })}
                  className={cn("grid h-10 w-10 place-items-center rounded-xl border text-xl transition", v.emoji === e ? "border-primary bg-primary-soft" : "border-transparent hover:bg-subtle")}
                >
                  {e || <span className="text-xs text-fg-muted">בלי</span>}
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold">סוג הדפים</h3>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="סוג הדפים">
              {(Object.keys(PAPERS) as Paper[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={v.paper === p}
                  onClick={() => set({ paper: p })}
                  className={cn("overflow-hidden rounded-xl border-2 text-sm font-medium transition", v.paper === p ? "border-primary" : "border-border hover:border-border-strong")}
                >
                  <div className={cn("paper h-12 [--lh:0.75rem]", p !== "blank" && `paper-${p}`)} />
                  <div className="py-1.5">{PAPERS[p].name}</div>
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className="order-first mx-auto w-36 sm:order-none sm:w-full sm:pt-6">
          <NotebookCover title={v.title} subtitle={v.subtitle} color={v.color} emoji={v.emoji} />
          <p className="mt-4 text-center text-xs text-fg-muted">ככה היא תיראה על המדף</p>
        </div>
      </div>
    </Modal>
  );
}
