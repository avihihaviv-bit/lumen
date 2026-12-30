"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Layers, Pencil, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { Button, LinkButton } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Badge, EmptyState } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { deleteCard } from "@/server/actions/flashcards";
import { formatInterval } from "@/lib/domain/srs";
import { CardEditor, type CardDraft, type Opt } from "./card-editor";
import { AIGenerateModal } from "./ai-generate";

export type CardRow = {
  id: string;
  front: string;
  back: string;
  subjectId: string | null;
  topicId: string | null;
  difficulty: number;
  imageUrl: string | null;
  state: string;
  intervalDays: number;
  dueAt: string;
  lapses: number;
  source: string;
};

const STATE_LABEL: Record<string, { label: string; tone: "neutral" | "primary" | "success" | "warning" }> = {
  new: { label: "חדשה", tone: "primary" },
  learning: { label: "בלמידה", tone: "warning" },
  relearning: { label: "בחזרה", tone: "warning" },
  review: { label: "נלמדה", tone: "success" },
};

export function FlashcardsClient({ cards, subjects, topics, aiReady, initialTopic }: { cards: CardRow[]; subjects: Opt[]; topics: Opt[]; aiReady: boolean; initialTopic?: string }) {
  const router = useRouter();
  const toast = useToast();
  const initialSubject = initialTopic ? topics.find((t) => t.id === initialTopic)?.subjectId ?? "" : "";
  const [q, setQ] = useState("");
  const [subjectId, setSubjectId] = useState(initialSubject);
  const [topicId, setTopicId] = useState(initialTopic ?? "");
  const [state, setState] = useState("");
  const [editing, setEditing] = useState<CardDraft | null>(null);
  const [gen, setGen] = useState(false);
  const now = Date.now();

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return cards.filter(
      (c) =>
        (!subjectId || c.subjectId === subjectId) &&
        (!topicId || c.topicId === topicId) &&
        (!state || (state === "due" ? Date.parse(c.dueAt) <= now : state === "learning" ? c.state === "learning" || c.state === "relearning" : c.state === state)) &&
        (!qq || c.front.toLowerCase().includes(qq) || c.back.toLowerCase().includes(qq)),
    );
  }, [cards, q, subjectId, topicId, state, now]);

  const remove = async (id: string) => {
    if (!confirm("למחוק את הכרטיסייה?")) return;
    const r = await deleteCard({ id });
    if (!r.ok) toast({ tone: "error", title: r.error });
    router.refresh();
  };

  const reviewHref = `/flashcards/review${topicId ? `?topic=${topicId}` : subjectId ? `?subject=${subjectId}` : ""}`;
  // What the review will really have: it follows the subject and topic, not the search.
  const dueInFilter = cards.filter((c) => (topicId ? c.topicId === topicId : !subjectId || c.subjectId === subjectId) && Date.parse(c.dueAt) <= now).length;

  return (
    <div className="space-y-4">
      <div className="card p-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש בכרטיסיות…" className="ps-9" aria-label="חיפוש" />
        </div>
        <div className="grid grid-cols-3 gap-2 lg:flex">
          <Select value={subjectId} onChange={(e) => (setSubjectId(e.target.value), setTopicId(""))} aria-label="מקצוע" className="lg:w-36">
            <option value="">כל המקצועות</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          <Select value={topicId} onChange={(e) => setTopicId(e.target.value)} aria-label="נושא" className="lg:w-36">
            <option value="">כל הנושאים</option>
            {topics
              .filter((t) => !subjectId || t.subjectId === subjectId)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </Select>
          <Select value={state} onChange={(e) => setState(e.target.value)} aria-label="מצב" className="lg:w-32">
            <option value="">כל המצבים</option>
            <option value="due">לחזרה עכשיו</option>
            <option value="new">חדשות</option>
            <option value="learning">בלמידה</option>
            <option value="review">נלמדו</option>
          </Select>
        </div>
        <div className="flex gap-2">
          <Button variant="soft" onClick={() => setGen(true)}>
            <Sparkles className="h-4 w-4" /> AI
          </Button>
          <Button variant="outline" onClick={() => setEditing({ front: "", back: "", subjectId: subjectId || null, topicId: topicId || null, difficulty: 2 })}>
            <Plus className="h-4 w-4" /> ידנית
          </Button>
          {dueInFilter ? <LinkButton href={reviewHref}>חזרה ({dueInFilter})</LinkButton> : <Button disabled>חזרה (0)</Button>}
        </div>
      </div>

      {cards.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Layers className="h-6 w-6" />}
            title="עוד אין כרטיסיות"
            description="צרו כרטיסיות ידנית, מתוך טקסט או קובץ, או תנו ל-AI לבנות אותן מנושא. המערכת תתזמן כל כרטיסייה לחזרה ברגע הנכון."
            action={
              <div className="flex gap-2">
                <Button onClick={() => setGen(true)} variant="soft">
                  <Sparkles className="h-4 w-4" /> יצירה עם AI
                </Button>
                <Button onClick={() => setEditing({ front: "", back: "", subjectId: null, topicId: null, difficulty: 2 })}>
                  <Plus className="h-4 w-4" /> כרטיסייה ידנית
                </Button>
              </div>
            }
          />
        </div>
      ) : filtered.length === 0 ? (
        <p className="text-center text-sm text-fg-muted py-10">אין כרטיסיות שמתאימות לסינון.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.slice(0, 300).map((c) => {
            const st = STATE_LABEL[c.state] ?? STATE_LABEL.new;
            const due = Date.parse(c.dueAt) <= now;
            return (
              <div key={c.id} className="card p-4 flex flex-col">
                <div className="flex-1">
                  <p className="font-medium text-sm whitespace-pre-wrap" dir="auto">
                    {c.front}
                  </p>
                  <p className="mt-2 text-sm text-fg-muted whitespace-pre-wrap line-clamp-3" dir="auto">
                    {c.back}
                  </p>
                </div>
                <div className="mt-3 flex items-center gap-1.5 flex-wrap">
                  <Badge tone={st.tone}>{st.label}</Badge>
                  {due ? <Badge tone="accent">לחזרה</Badge> : <Badge><span suppressHydrationWarning>בעוד {formatInterval((Date.parse(c.dueAt) - now) / 864e5)}</span></Badge>}
                  {c.lapses > 0 && <Badge tone="warning">נשכחה {c.lapses}×</Badge>}
                  {c.source === "ai" && <Badge>AI</Badge>}
                  <span className="flex-1" />
                  <button
                    onClick={() => setEditing({ id: c.id, front: c.front, back: c.back, subjectId: c.subjectId, topicId: c.topicId, difficulty: c.difficulty, imageUrl: c.imageUrl })}
                    className="p-2.5 sm:p-1 text-fg-subtle hover:text-fg"
                    aria-label="עריכה"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={() => remove(c.id)} className="p-2.5 sm:p-1 text-fg-subtle hover:text-danger" aria-label="מחיקה">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {filtered.length > 300 && <p className="text-center text-xs text-fg-muted">מוצגות 300 הראשונות — צמצמו בעזרת הסינון.</p>}
      {editing && <CardEditor initial={editing} subjects={subjects} topics={topics} onClose={() => setEditing(null)} />}
      {gen && <AIGenerateModal subjects={subjects} topics={topics} aiReady={aiReady} onClose={() => setGen(false)} defaults={{ subjectId, topicId }} />}
    </div>
  );
}
