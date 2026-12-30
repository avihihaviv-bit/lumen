"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Alert } from "@/components/ui/misc";
import { FilePicker, type PickedFile } from "@/components/ui/file-picker";
import { useToast } from "@/components/ui/toast";
import { createMaterial, importDocument, updateMaterial } from "@/server/actions/library";

export type Opt = { id: string; name: string; subjectId?: string | null };
export type MaterialDraft = {
  id?: string;
  type: "lesson" | "summary" | "note" | "cornell" | "video" | "link" | "conversation" | "research" | "document";
  title: string;
  content: string;
  sourceUrl: string;
  subjectId: string | null;
  topicId: string | null;
  examId: string | null;
  folderId: string | null;
  cornell?: { cues: string; notes: string; keywords: string; summary: string };
};

export const TYPE_LABEL: Record<string, string> = {
  lesson: "שיעור",
  summary: "סיכום",
  note: "הערה",
  cornell: "סיכום קורנל",
  video: "סרטון",
  link: "קישור",
  conversation: "שיחה",
  research: "מחקר",
  document: "מסמך",
};

export function MaterialEditor({ initial, subjects, topics, exams, folders, onClose }: { initial: MaterialDraft; subjects: Opt[]; topics: Opt[]; exams: Opt[]; folders: Opt[]; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState<MaterialDraft>(initial);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const isCornell = v.type === "cornell";
  const isUrl = v.type === "video" || v.type === "link";
  const c = v.cornell ?? { cues: "", notes: "", keywords: "", summary: "" };

  const save = async () => {
    setSaving(true);
    const payload = { type: v.type, title: v.title, content: v.content, sourceUrl: v.sourceUrl || null, subjectId: v.subjectId, topicId: v.topicId, examId: v.examId, folderId: v.folderId, cornell: isCornell ? c : undefined };
    const r = v.id ? await updateMaterial({ ...payload, id: v.id }) : await createMaterial(payload);
    setSaving(false);
    if (!r.ok) {
      const fe = r.fieldErrors ?? {};
      return setErrs(fe.title || (isUrl && fe.sourceUrl) ? fe : { ...fe, title: r.error });
    }
    setErrs({});
    toast({ tone: "success", title: "נשמר בספרייה" });
    onClose();
    if (!v.id && r.data) router.push(`/library/${(r.data as { id: string }).id}`);
    else router.refresh();
  };

  return (
    <Modal
      open
      askFirst
      size="lg"
      onClose={onClose}
      title={v.id ? "עריכה" : `${TYPE_LABEL[v.type]} ${["note", "conversation"].includes(v.type) ? "חדשה" : "חדש"}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            ביטול
          </Button>
          <Button onClick={save} loading={saving}>
            שמירה
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="כותרת" error={errs.title}>
          <Input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} autoFocus dir="auto" />
        </Field>
        {isUrl && (
          <Field label={v.type === "video" ? "קישור לסרטון (YouTube וכו׳)" : "כתובת"} error={errs.sourceUrl}>
            <Input value={v.sourceUrl} onChange={(e) => setV({ ...v, sourceUrl: e.target.value })} dir="ltr" placeholder="https://" />
          </Field>
        )}
        {isCornell ? (
          <div className="space-y-3">
            <p className="text-xs text-fg-muted">שיטת קורנל: הערות בזמן הלמידה, שאלות מפתח בצד לשליפה עצמית, מילות מפתח וסיכום קצר במילים שלך.</p>
            <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
              <Field label="שאלות מפתח (צד)">
                <Textarea value={c.cues} onChange={(e) => setV({ ...v, cornell: { ...c, cues: e.target.value } })} className="min-h-48" dir="auto" />
              </Field>
              <Field label="הערות עיקריות">
                <Textarea value={c.notes} onChange={(e) => setV({ ...v, cornell: { ...c, notes: e.target.value } })} className="min-h-48" dir="auto" />
              </Field>
            </div>
            <Field label="מילות מפתח">
              <Input value={c.keywords} onChange={(e) => setV({ ...v, cornell: { ...c, keywords: e.target.value } })} dir="auto" />
            </Field>
            <Field label="סיכום (2-4 משפטים במילים שלך)">
              <Textarea value={c.summary} onChange={(e) => setV({ ...v, cornell: { ...c, summary: e.target.value } })} dir="auto" />
            </Field>
          </div>
        ) : (
          <Field label={isUrl ? "הערות (אופציונלי)" : "תוכן"} hint="אפשר להשתמש ב-Markdown: # כותרת, - רשימה, **הדגשה**">
            <Textarea value={v.content} onChange={(e) => setV({ ...v, content: e.target.value })} className="min-h-56 font-mono text-[13px]" dir="auto" />
          </Field>
        )}
        <Classification v={v} setV={setV} subjects={subjects} topics={topics} exams={exams} folders={folders} />
      </div>
    </Modal>
  );
}

function Classification({ v, setV, subjects, topics, exams, folders }: { v: MaterialDraft; setV: (v: MaterialDraft) => void; subjects: Opt[]; topics: Opt[]; exams: Opt[]; folders: Opt[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
      <Field label="מבחן">
        <Select value={v.examId ?? ""} onChange={(e) => setV({ ...v, examId: e.target.value || null })}>
          <option value="">—</option>
          {exams.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="תיקייה">
        <Select value={v.folderId ?? ""} onChange={(e) => setV({ ...v, folderId: e.target.value || null })}>
          <option value="">—</option>
          {folders.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );
}

export function ImportModal({ subjects, topics, folders, aiReady, onClose }: { subjects: Opt[]; topics: Opt[]; folders: Opt[]; aiReady: boolean; onClose: () => void }) {
  const router = useRouter();
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [topicId, setTopicId] = useState("");
  const [folderId, setFolderId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setLoading(true);
    setError(null);
    const r = await importDocument({ files, title: title || undefined, subjectId: subjectId || null, topicId: topicId || null, folderId: folderId || null });
    setLoading(false);
    if (!r.ok) return setError(r.error);
    onClose();
    router.push(`/library/${r.data.id}`);
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="ייבוא מסמך"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            ביטול
          </Button>
          <Button onClick={go} loading={loading} disabled={!files.length}>
            ייבוא
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Alert tone="danger" title={error} />}
        <p className="text-sm text-fg-muted">
          קובצי טקסט נשמרים כמו שהם. {aiReady ? "PDF ותמונות (כמו צילום מחברת) עוברים חילוץ וארגון לסיכום לימודי עם AI." : "ייבוא PDF ותמונות דורש AI, שאינו מוגדר כרגע."}
        </p>
        <FilePicker files={files} onChange={setFiles} />
        <Field label="כותרת (אופציונלי)">
          <Input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="מקצוע">
            <Select value={subjectId} onChange={(e) => (setSubjectId(e.target.value), setTopicId(""))}>
              <option value="">—</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="נושא">
            <Select value={topicId} onChange={(e) => (setTopicId(e.target.value), setSubjectId((s) => s || (topics.find((t) => t.id === e.target.value)?.subjectId ?? "")))}>
              <option value="">—</option>
              {topics
                .filter((t) => !subjectId || t.subjectId === subjectId)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="תיקייה">
            <Select value={folderId} onChange={(e) => setFolderId(e.target.value)}>
              <option value="">—</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </div>
    </Modal>
  );
}
