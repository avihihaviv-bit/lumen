"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardCheck, FileText, Layers, Pencil, Sparkles, Trash2, NotebookPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { materialToNotebook } from "@/server/actions/notebooks";
import { Modal } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/form";
import { Alert } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { cardsFromMaterial, deleteMaterial, summarizeMaterial } from "@/server/actions/library";
import { saveCards } from "@/server/actions/flashcards";
import { createPractice } from "@/server/actions/practice";
import { MaterialEditor, type MaterialDraft, type Opt } from "./material-editor";

export function MaterialActions({ draft, subjects, topics, exams, folders, aiReady, content }: { draft: MaterialDraft & { id: string }; subjects: Opt[]; topics: Opt[]; exams: Opt[]; folders: Opt[]; aiReady: boolean; content: string }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [cards, setCards] = useState<{ front: string; back: string; difficulty: number }[] | null>(null);

  const remove = async () => {
    if (!confirm("למחוק את החומר? הפעולה אינה הפיכה.")) return;
    const r = await deleteMaterial({ id: draft.id });
    if (!r.ok) return toast({ tone: "error", title: r.error });
    router.push("/library");
    router.refresh();
  };
  const summarize = async () => {
    setBusy("s");
    const r = await summarizeMaterial({ id: draft.id });
    setBusy(null);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    router.push(`/library/${r.data.id}`);
  };
  const makeCards = async () => {
    setBusy("c");
    const r = await cardsFromMaterial({ id: draft.id, count: 12 });
    setBusy(null);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    setCards(r.data.cards);
  };
  const saveAll = async () => {
    if (!cards?.length) return;
    const empty = cards.findIndex((c) => !c.front.trim() || !c.back.trim());
    if (empty >= 0) return toast({ tone: "error", title: `בכרטיסייה ${empty + 1} חסר טקסט באחד הצדדים` });
    setBusy("save");
    const r = await saveCards({ cards, subjectId: draft.subjectId, topicId: draft.topicId, materialId: draft.id, source: "lesson" });
    setBusy(null);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    toast({ tone: "success", title: `${r.data.count} כרטיסיות נוספו לחזרה מרווחת` });
    setCards(null);
  };
  const toNotebook = async () => {
    setBusy("n");
    const r = await materialToNotebook({ materialId: draft.id });
    setBusy(null);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    toast({ tone: "success", title: r.data.created ? `נפתחה מחברת ${r.data.notebook} והחומר הועתק אליה` : `הועתק למחברת ${r.data.notebook}` });
    router.push(`/notebooks/${r.data.notebookId}?p=${r.data.pageId}`);
  };
  const quiz = async () => {
    setBusy("q");
    const r = await createPractice({ mode: "practice", subjectId: draft.subjectId, topicIds: draft.topicId ? [draft.topicId] : [], difficulty: "mixed", count: 8, types: ["mcq", "tf", "numeric", "open"], source: "ai", adaptive: false, text: content.slice(0, 60000), files: [], title: `בוחן: ${draft.title}`.slice(0, 200) });
    setBusy(null);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    router.push(`/practice/attempt/${r.data.attemptId}`);
  };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
          <Pencil className="h-4 w-4" /> עריכה
        </Button>
        {content.trim().length > 0 && (
          <Button variant="outline" size="sm" onClick={toNotebook} loading={busy === "n"}>
            <NotebookPen className="h-4 w-4" /> למחברת
          </Button>
        )}
        {aiReady && content.trim().length > 40 && (
          <>
            <Button variant="soft" size="sm" onClick={makeCards} loading={busy === "c"}>
              <Layers className="h-4 w-4" /> כרטיסיות
            </Button>
            <Button variant="soft" size="sm" onClick={quiz} loading={busy === "q"}>
              <ClipboardCheck className="h-4 w-4" /> בוחן
            </Button>
            {draft.type !== "summary" && (
              <Button variant="soft" size="sm" onClick={summarize} loading={busy === "s"}>
                <FileText className="h-4 w-4" /> סיכום
              </Button>
            )}
          </>
        )}
        <Button variant="ghost" size="sm" onClick={remove} className="text-danger">
          <Trash2 className="h-4 w-4" /> מחיקה
        </Button>
      </div>
      {editing && <MaterialEditor initial={draft} subjects={subjects} topics={topics} exams={exams} folders={folders} onClose={() => setEditing(false)} />}
      {cards && (
        <Modal
          open
          size="lg"
          onClose={() => confirm("הכרטיסיות עוד לא נשמרו. לסגור בכל זאת?") && setCards(null)}
          title="כרטיסיות מהחומר"
          footer={
            <>
              <Button variant="ghost" onClick={() => setCards(null)}>
                ביטול
              </Button>
              <Button onClick={saveAll} loading={busy === "save"}>
                <Sparkles className="h-4 w-4" /> שמירת {cards.length}
              </Button>
            </>
          }
        >
          <Alert tone="primary" title="בדקו וערכו לפני השמירה" className="mb-3" />
          <div className="space-y-2">
            {cards.map((c, i) => (
              <div key={i} className="grid items-start gap-2 sm:grid-cols-[1fr_1fr_auto] rounded-xl border border-border p-2">
                <Textarea value={c.front} onChange={(e) => setCards(cards.map((x, j) => (j === i ? { ...x, front: e.target.value } : x)))} className="min-h-14" dir="auto" aria-label="צד קדמי" />
                <Textarea value={c.back} onChange={(e) => setCards(cards.map((x, j) => (j === i ? { ...x, back: e.target.value } : x)))} className="min-h-14 bg-subtle" dir="auto" aria-label="צד אחורי" />
                <button type="button" onClick={() => setCards(cards.length > 1 ? cards.filter((_, j) => j !== i) : null)} className="hit p-2 text-fg-subtle hover:text-danger" aria-label={`הסרת כרטיסייה ${i + 1}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
