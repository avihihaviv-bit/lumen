"use client";
import { NumberInput } from "@/components/ui/number-input";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Alert } from "@/components/ui/misc";
import { FilePicker, type PickedFile } from "@/components/ui/file-picker";
import { useToast } from "@/components/ui/toast";
import { aiGenerateCards, saveCards } from "@/server/actions/flashcards";
import type { Opt } from "./card-editor";

type Draft = { front: string; back: string; difficulty: number };

export function AIGenerateModal({ subjects, topics, aiReady, onClose, defaults }: { subjects: Opt[]; topics: Opt[]; aiReady: boolean; onClose: () => void; defaults?: { subjectId?: string; topicId?: string } }) {
  const router = useRouter();
  const toast = useToast();
  const [subjectId, setSubjectId] = useState(defaults?.subjectId ?? "");
  const [topicId, setTopicId] = useState(defaults?.topicId ?? "");
  const [count, setCount] = useState(10);
  const [language, setLanguage] = useState<"auto" | "he" | "en">("auto");
  const [text, setText] = useState("");
  const [focus, setFocus] = useState("");
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [saving, setSaving] = useState(false);

  const generate = async () => {
    setLoading(true);
    setError(null);
    const r = await aiGenerateCards({ subjectId: subjectId || null, topicId: topicId || null, count, language, text: text || undefined, focus: focus || undefined, files });
    setLoading(false);
    if (!r.ok) return setError(r.error);
    if (!r.data.length) return setError("לא נוצרו כרטיסיות. נסו לפרט יותר.");
    setDrafts(r.data);
  };
  const save = async () => {
    if (!drafts?.length) return;
    const empty = drafts.findIndex((d) => !d.front.trim() || !d.back.trim());
    if (empty >= 0) return setError(`בכרטיסייה ${empty + 1} חסר טקסט באחד הצדדים. מלאו אותו, או הסירו את הכרטיסייה.`);
    setError(null);
    setSaving(true);
    const r = await saveCards({ subjectId: subjectId || null, topicId: topicId || null, source: "ai", cards: drafts });
    setSaving(false);
    if (!r.ok) return setError(r.error);
    toast({ tone: "success", title: `${r.data.count} כרטיסיות נשמרו` });
    router.refresh();
    onClose();
  };

  const close = () => {
    if (drafts?.length && !confirm("הכרטיסיות עוד לא נשמרו. לסגור בכל זאת?")) return;
    onClose();
  };
  return (
    <Modal
      open
      onClose={close}
      size="lg"
      title="יצירת כרטיסיות עם AI"
      footer={
        drafts ? (
          <>
            <Button variant="ghost" onClick={() => confirm("לחזור לטופס? הכרטיסיות שנוצרו יימחקו.") && (setError(null), setDrafts(null))}>
              חזרה
            </Button>
            <Button onClick={save} loading={saving} disabled={!drafts.length}>
              שמירת {drafts.length} כרטיסיות
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>
              ביטול
            </Button>
            <Button onClick={generate} loading={loading} disabled={!aiReady}>
              <Sparkles className="h-4 w-4" /> יצירה
            </Button>
          </>
        )
      }
    >
      {!aiReady && <Alert tone="warning" title="תכונות ה-AI אינן מוגדרות" className="mb-4">הוסיפו מפתח AI בעמוד מפתחות AI שבתפריט. בינתיים אפשר ליצור כרטיסיות ידנית.</Alert>}
      {error && <Alert tone="danger" title={error} className="mb-4" />}
      {drafts ? (
        <div className="space-y-3">
          <p className="text-sm text-fg-muted">בדקו וערכו לפני השמירה. AI עלול לטעות — כדאי לוודא שהתשובות נכונות.</p>
          {drafts.map((d, i) => (
            <div key={i} className="rounded-xl border border-border p-3 space-y-2">
              <div className="flex gap-2">
                <Textarea value={d.front} onChange={(e) => setDrafts(drafts.map((x, j) => (j === i ? { ...x, front: e.target.value } : x)))} className="min-h-14" dir="auto" aria-label="צד קדמי" />
                <button type="button" onClick={() => setDrafts(drafts.filter((_, j) => j !== i))} className="self-start p-2 text-fg-subtle hover:text-danger" aria-label={`הסרת כרטיסייה ${i + 1}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <Textarea value={d.back} onChange={(e) => setDrafts(drafts.map((x, j) => (j === i ? { ...x, back: e.target.value } : x)))} className="min-h-14 bg-subtle" dir="auto" aria-label="צד אחורי" />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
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
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="מספר כרטיסיות">
              <NumberInput min={1} max={30} value={count} onChange={setCount} />
            </Field>
            <Field label="שפה">
              <Select value={language} onChange={(e) => setLanguage(e.target.value as "auto")}>
                <option value="auto">אוטומטי</option>
                <option value="he">עברית</option>
                <option value="en">English</option>
              </Select>
            </Field>
          </div>
          <Field label="דגש (אופציונלי)" hint="למשל: הגדרות בלבד, תאריכים חשובים, מילים מיחידה 4">
            <Input value={focus} maxLength={500} onChange={(e) => setFocus(e.target.value)} />
          </Field>
          <Field label="חומר מקור (אופציונלי)" hint="הדביקו סיכום או טקסט — הכרטיסיות יתבססו עליו בלבד">
            <Textarea value={text} maxLength={60000} onChange={(e) => setText(e.target.value)} className="min-h-28" dir="auto" />
          </Field>
          <FilePicker files={files} onChange={setFiles} />
        </div>
      )}
    </Modal>
  );
}
