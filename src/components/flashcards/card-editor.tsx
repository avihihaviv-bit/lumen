"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { createCard, updateCard } from "@/server/actions/flashcards";

export type Opt = { id: string; name: string; subjectId?: string };
export type CardDraft = { id?: string; front: string; back: string; subjectId: string | null; topicId: string | null; difficulty: number; imageUrl?: string | null };

export function CardEditor({ initial, subjects, topics, onClose }: { initial: CardDraft; subjects: Opt[]; topics: Opt[]; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState<CardDraft>(initial);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [another, setAnother] = useState(false);
  /** A new dialog for every card, so a saved one isn't counted as unsaved text. */
  const [round, setRound] = useState(0);
  const save = async (keepOpen: boolean) => {
    setSaving(true);
    const payload = { front: v.front, back: v.back, subjectId: v.subjectId, topicId: v.topicId, difficulty: v.difficulty, imageUrl: v.imageUrl || null };
    const r = v.id ? await updateCard({ ...payload, id: v.id }) : await createCard(payload);
    setSaving(false);
    if (!r.ok) {
      const fe = r.fieldErrors ?? {};
      return setErrs(fe.front || fe.back || fe.imageUrl ? fe : { ...fe, front: r.error });
    }
    setErrs({});
    toast({ tone: "success", title: v.id ? "הכרטיסייה עודכנה" : "הכרטיסייה נוספה" });
    router.refresh();
    if (keepOpen) {
      setV({ ...v, front: "", back: "", imageUrl: "" });
      setAnother(true);
      setRound((n) => n + 1);
    } else onClose();
  };
  return (
    <Modal
      open
      askFirst
      key={round}
      onClose={onClose}
      title={v.id ? "עריכת כרטיסייה" : "כרטיסייה חדשה"}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {another ? "סיום" : "ביטול"}
          </Button>
          {!v.id && (
            <Button variant="secondary" onClick={() => save(true)} loading={saving}>
              שמירה והוספת עוד
            </Button>
          )}
          <Button onClick={() => save(false)} loading={saving}>
            שמירה
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="צד קדמי (שאלה)" htmlFor="front" error={errs.front}>
          <Textarea id="front" value={v.front} onChange={(e) => setV({ ...v, front: e.target.value })} dir="auto" autoFocus />
        </Field>
        <Field label="צד אחורי (תשובה)" htmlFor="back" error={errs.back}>
          <Textarea id="back" value={v.back} onChange={(e) => setV({ ...v, back: e.target.value })} dir="auto" />
        </Field>
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="מקצוע">
            <Select value={v.subjectId ?? ""} onChange={(e) => setV({ ...v, subjectId: e.target.value || null, topicId: null })}>
              <option value="">—</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="נושא">
            <Select value={v.topicId ?? ""} onChange={(e) => setV({ ...v, topicId: e.target.value || null, subjectId: v.subjectId ?? topics.find((t) => t.id === e.target.value)?.subjectId ?? null })}>
              <option value="">—</option>
              {topics
                .filter((t) => !v.subjectId || t.subjectId === v.subjectId)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="קושי">
            <Select value={v.difficulty} onChange={(e) => setV({ ...v, difficulty: Number(e.target.value) })}>
              <option value={1}>קל</option>
              <option value={2}>בינוני</option>
              <option value={3}>קשה</option>
            </Select>
          </Field>
        </div>
        <Field label="קישור לתמונה" hint="אופציונלי — כתובת תמונה (https://…) שתוצג בכרטיסייה" error={errs.imageUrl}>
          <Input dir="ltr" value={v.imageUrl ?? ""} onChange={(e) => setV({ ...v, imageUrl: e.target.value })} placeholder="https://" />
        </Field>
      </div>
    </Modal>
  );
}
