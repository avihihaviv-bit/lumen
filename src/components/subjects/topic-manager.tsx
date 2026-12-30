"use client";
import { useDismiss } from "@/lib/use-dismiss";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardCheck, Layers, MessageCircle, MoreVertical, Pencil, Plus, Trash2, Brain } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Badge, EmptyState, Progress } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/components/providers/i18n";
import { createTopics, deleteTopic, updateTopic } from "@/server/actions/curriculum";

export type TopicView = {
  id: string;
  name: string;
  description: string;
  difficulty: number;
  understanding: number;
  attempts: number;
  accuracy: number | null;
  level: string;
  retention: number;
  dueCards: number;
  failStreak: number;
  topMistake: string | null;
  method: { method: string; reason: string };
};

export function TopicManager({ subjectId, topics }: { subjectId: string; topics: TopicView[] }) {
  const { dict } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<TopicView | null>(null);
  const [menu, setMenu] = useState<string | null>(null);

  const menuRef = useDismiss<HTMLDivElement>(menu !== null, () => setMenu(null));

  const add = async () => {
    if (adding) return;
    const names = draft.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
    if (!names.length) return;
    setAdding(true);
    const r = await createTopics({ subjectId, names });
    setAdding(false);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    setDraft("");
    router.refresh();
  };

  const remove = async (t: TopicView) => {
    if (!confirm(`למחוק את "${t.name}"? ${dict.common.confirmDelete}`)) return;
    const r = await deleteTopic({ id: t.id });
    if (!r.ok) return toast({ tone: "error", title: r.error });
    toast({ tone: "success", title: "הנושא נמחק" });
    router.refresh();
  };

  return (
    <div className="space-y-4">
      <div className="card p-4 flex flex-col sm:flex-row gap-2">
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && add()} placeholder="הוספת נושאים — אפשר כמה, מופרדים בפסיק" aria-label="נושאים חדשים" />
        <Button onClick={add} loading={adding}>
          <Plus className="h-4 w-4" /> הוספה
        </Button>
      </div>

      {topics.length === 0 ? (
        <div className="card">
          <EmptyState icon={<Brain className="h-6 w-6" />} title="אין עדיין נושאים" description="פרקו את המקצוע לנושאים — כך המאמן יכול למדוד הבנה ולתעדף חזרה בדיוק." />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {topics.map((t) => (
            <div key={t.id} className="card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-semibold">{t.name}</h2>
                  {t.description && <p className="text-xs text-fg-muted mt-0.5 line-clamp-2">{t.description}</p>}
                </div>
                <div className="relative" ref={menu === t.id ? menuRef : undefined}>
                  <button onClick={() => setMenu(menu === t.id ? null : t.id)} className="rounded-lg p-1.5 text-fg-subtle hover:bg-subtle" type="button" aria-expanded={menu === t.id} aria-label={`פעולות עבור ${t.name}`}>
                    <MoreVertical className="h-4 w-4" />
                  </button>
                  {menu === t.id && (
                    <div className="absolute end-0 z-10 mt-1 w-36 card p-1 shadow-[var(--shadow-lg)]">
                      <button onClick={() => (setEditing(t), setMenu(null))} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-subtle">
                        <Pencil className="h-3.5 w-3.5" /> {dict.common.edit}
                      </button>
                      <button onClick={() => (setMenu(null), remove(t))} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-danger hover:bg-danger-soft">
                        <Trash2 className="h-3.5 w-3.5" /> {dict.common.delete}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-3">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-fg-muted">הבנה</span>
                  <span className="font-medium tabular-nums">{t.attempts ? `${Math.round(t.understanding)}%` : "—"}</span>
                </div>
                <Progress value={t.understanding} tone={t.understanding >= 70 ? "success" : t.understanding >= 40 ? "primary" : "warning"} label={`הבנה ב${t.name}`} />
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge tone="primary">{dict.levels[t.level as keyof typeof dict.levels] ?? t.level}</Badge>
                {t.accuracy !== null && <Badge>דיוק {Math.round(t.accuracy * 100)}%</Badge>}
                {t.attempts > 0 && <Badge tone={t.retention < 0.5 ? "warning" : "neutral"}>זיכרון {Math.round(t.retention * 100)}%</Badge>}
                {t.dueCards > 0 && <Badge tone="accent">{t.dueCards} לחזרה</Badge>}
                {t.failStreak >= 2 && <Badge tone="danger">{t.failStreak} טעויות ברצף</Badge>}
                {t.topMistake && <Badge tone="warning">טעות נפוצה: {dict.mistakes[t.topMistake as keyof typeof dict.mistakes] ?? t.topMistake}</Badge>}
              </div>

              <p className="mt-3 rounded-lg bg-subtle px-3 py-2 text-xs text-fg-muted leading-relaxed">
                <span className="font-medium text-fg">שיטה מומלצת: {dict.methods[t.method.method as keyof typeof dict.methods] ?? t.method.method}.</span> {t.method.reason}
              </p>

              <div className="mt-3 grid grid-cols-3 gap-1.5">
                <Link href={`/practice/new?topic=${t.id}&adaptive=1`} className="flex items-center justify-center gap-1.5 rounded-lg bg-subtle py-2 text-xs font-medium hover:bg-muted">
                  <ClipboardCheck className="h-3.5 w-3.5" /> תרגול
                </Link>
                <Link href={`/flashcards?topic=${t.id}`} className="flex items-center justify-center gap-1.5 rounded-lg bg-subtle py-2 text-xs font-medium hover:bg-muted">
                  <Layers className="h-3.5 w-3.5" /> כרטיסיות
                </Link>
                <Link href={`/tutor?topic=${t.id}`} className="flex items-center justify-center gap-1.5 rounded-lg bg-subtle py-2 text-xs font-medium hover:bg-muted">
                  <MessageCircle className="h-3.5 w-3.5" /> מורה
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && <EditTopicModal topic={editing} subjectId={subjectId} onClose={() => setEditing(null)} />}
    </div>
  );
}

function EditTopicModal({ topic, subjectId, onClose }: { topic: TopicView; subjectId: string; onClose: () => void }) {
  const router = useRouter();
  const { dict } = useI18n();
  const [name, setName] = useState(topic.name);
  const [description, setDescription] = useState(topic.description);
  const [difficulty, setDifficulty] = useState(topic.difficulty);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string>();
  const save = async () => {
    setSaving(true);
    const r = await updateTopic({ id: topic.id, subjectId, name, description, difficulty });
    setSaving(false);
    if (!r.ok) return setErr(r.fieldErrors?.name ?? r.error);
    onClose();
    router.refresh();
  };
  return (
    <Modal open askFirst onClose={onClose} title="עריכת נושא" footer={<><Button variant="ghost" onClick={onClose}>{dict.common.cancel}</Button><Button onClick={save} loading={saving}>{dict.common.save}</Button></>}>
      <div className="space-y-4">
        <Field label="שם" htmlFor="tname" error={err}>
          <Input id="tname" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="תיאור / מה נכלל" htmlFor="tdesc">
          <Textarea id="tdesc" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label={`קושי: ${difficulty}/5`} htmlFor="tdiff">
          <input id="tdiff" type="range" min={1} max={5} value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value))} className="w-full accent-[var(--primary)]" />
        </Field>
      </div>
    </Modal>
  );
}
