"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/components/providers/i18n";
import { COLOR_KEYS, colorOf } from "@/lib/colors";
import { cn } from "@/lib/cn";
import { createSubject, updateSubject } from "@/server/actions/curriculum";

type Kind = "math" | "english" | "history" | "biology" | "physics" | "chemistry" | "language" | "literature" | "other";
const COLOR_HE: Record<string, string> = { indigo: "כחול-סגול", violet: "סגול", pink: "ורוד", red: "אדום", orange: "כתום", amber: "צהוב-כתום", green: "ירוק", teal: "ירוק-כחול", cyan: "תכלת", blue: "כחול" };
export type SubjectDraft = { id?: string; name: string; kind: Kind; color: string; difficulty: number };

export function SubjectFormModal({ open, onClose, initial }: { open: boolean; onClose: () => void; initial?: SubjectDraft }) {
  const { dict } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState<SubjectDraft>(initial ?? { name: "", kind: "other", color: "indigo", difficulty: 3 });
  const [err, setErr] = useState<string>();
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    setSaving(true);
    const r = v.id ? await updateSubject({ ...v, id: v.id }) : await createSubject(v);
    setSaving(false);
    if (!r.ok) return setErr(r.fieldErrors?.name ?? r.error);
    toast({ tone: "success", title: v.id ? "המקצוע עודכן" : "המקצוע נוסף" });
    onClose();
    router.refresh();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={v.id ? "עריכת מקצוע" : "מקצוע חדש"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {dict.common.cancel}
          </Button>
          <Button onClick={submit} loading={saving}>
            {dict.common.save}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="שם המקצוע" htmlFor="sname" error={err}>
          <Input id="sname" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} autoFocus />
        </Field>
        <Field label="סוג" htmlFor="skind" hint="משפיע על שיטות הלמידה שהמאמן יבחר">
          <Select id="skind" value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value as Kind })}>
            {Object.entries(dict.subjectKinds).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={`רמת קושי עבורך: ${v.difficulty}/5`} htmlFor="sdiff">
          <input id="sdiff" type="range" min={1} max={5} value={v.difficulty} onChange={(e) => setV({ ...v, difficulty: Number(e.target.value) })} className="w-full accent-[var(--primary)]" />
        </Field>
        <div>
          <div className="text-sm font-medium mb-2">צבע</div>
          <div className="flex flex-wrap gap-2">
            {COLOR_KEYS.map((c) => (
              <button
                key={c}
                onClick={() => setV({ ...v, color: c })}
                className={cn("h-8 w-8 rounded-full ring-offset-2 ring-offset-[var(--bg-elevated)]", v.color === c && "ring-2 ring-[var(--fg)]")}
                style={{ background: colorOf(c) }}
                aria-label={COLOR_HE[c] ?? c}
                type="button"
                aria-pressed={v.color === c}
              />
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function NewSubjectButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>+ מקצוע חדש</Button>
      {open && <SubjectFormModal open onClose={() => setOpen(false)} />}
    </>
  );
}
