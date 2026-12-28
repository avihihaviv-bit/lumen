"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { createMaterial } from "@/server/actions/library";

export function CornellForm({ topicId, subjectId, topicName }: { topicId: string | null; subjectId: string | null; topicName: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const [title, setTitle] = useState(topicName ? `סיכום קורנל: ${topicName}` : "");
  const [c, setC] = useState({ cues: "", notes: "", keywords: "", summary: "" });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    const r = await createMaterial({ type: "cornell", title, content: "", sourceUrl: null, subjectId, topicId, examId: null, folderId: null, cornell: c });
    setSaving(false);
    if (!r.ok) return toast({ tone: "error", title: Object.values(r.fieldErrors ?? {})[0] ?? r.error });
    toast({ tone: "xp", title: "הסיכום נשמר בספרייה", body: r.data.xp ? `+${r.data.xp} XP` : undefined });
    router.push(`/library/${r.data.id}`);
  };
  return (
    <div className="card overflow-hidden">
      <div className="p-4 border-b border-border">
        <Field label="כותרת">
          <Input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} dir="auto" />
        </Field>
      </div>
      <div className="grid md:grid-cols-[1fr_2fr]">
        <div className="p-4 border-b md:border-b-0 md:border-e border-border bg-subtle/40">
          <Field label="שאלות מפתח" hint="שאלות שהתשובה עליהן נמצאת בהערות — לשליפה עצמית אחר כך">
            <Textarea value={c.cues} onChange={(e) => setC({ ...c, cues: e.target.value })} className="min-h-72 bg-elevated" dir="auto" />
          </Field>
        </div>
        <div className="p-4">
          <Field label="הערות" hint="רשמו בזמן הלמידה — נקודות, הגדרות, דוגמאות">
            <Textarea value={c.notes} onChange={(e) => setC({ ...c, notes: e.target.value })} className="min-h-72" dir="auto" />
          </Field>
        </div>
      </div>
      <div className="p-4 border-t border-border space-y-3">
        <Field label="מילות מפתח">
          <Input value={c.keywords} onChange={(e) => setC({ ...c, keywords: e.target.value })} dir="auto" />
        </Field>
        <Field label="סיכום במילים שלך" hint="2-4 משפטים: מה הרעיון המרכזי?">
          <Textarea value={c.summary} onChange={(e) => setC({ ...c, summary: e.target.value })} dir="auto" />
        </Field>
        <Button onClick={save} loading={saving} disabled={!title.trim() || !c.notes.trim()}>
          שמירה בספרייה
        </Button>
      </div>
    </div>
  );
}
