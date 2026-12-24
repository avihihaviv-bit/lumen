"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { BookmarkPlus, History, MessageCircle, Plus, Trash2, Sparkles, Lightbulb, ListChecks, FileText, Baby, PenLine, Languages, Presentation, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { Alert } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { ChatComposer, ChatError, ChatMessages, useChatStream } from "@/components/chat/chat-panel";
import { deleteConversation, getConversation, listConversations, saveConversationToLibrary } from "@/server/actions/conversations";

const MODES = [
  { v: "guided", label: "מודרך", hint: "שאלות מכוונות במקום תשובות מוכנות" },
  { v: "quick", label: "מהיר", hint: "תשובה קצרה וישירה" },
  { v: "detailed", label: "מפורט", hint: "הסבר מעמיק עם דוגמאות" },
  { v: "steps", label: "שלב-שלב", hint: "שלב אחד בכל פעם עם מיני-תרגיל" },
  { v: "practice", label: "תרגול", hint: "תרגיל, בדיקה, ועוד תרגיל" },
  { v: "exam", label: "מבחן", hint: "שאלות ברמת מבחן, ציון בסוף" },
  { v: "conversation", label: "שיחה באנגלית", hint: "מדברים באנגלית ברמה שלכם, ומקבלים תיקונים בעברית (אפשר גם בקול 🎤)" },
];

const QUICK = [
  { icon: Baby, label: "הסבר פשוט יותר", text: "תוכל להסביר את זה בצורה פשוטה יותר, עם דוגמה מהחיים שלי?" },
  { icon: Lightbulb, label: "עוד דוגמה", text: "תן לי עוד 2 דוגמאות באנגלית, עם התרגום." },
  { icon: Target, label: "בחן אותי", text: "בחן אותי: 3 שאלות קצרות על מה שלמדנו, אחת בכל פעם. אל תגלה את התשובה לפני שאני עונה." },
  { icon: PenLine, label: "תרגיל", text: "תן לי תרגיל אחד לבדיקה עצמית בנושא הזה." },
  { icon: Languages, label: "תרגום", text: "תרגם לעברית את המשפטים באנגלית מההודעה האחרונה שלך." },
  { icon: ListChecks, label: "שלבי פתרון", text: "תראה לי פתרון מלא שלב אחר שלב." },
  { icon: FileText, label: "סיכום", text: "סכם לי את מה שלמדנו בנקודות קצרות, עם הכלל והדוגמה לכל נקודה." },
];

const SUGGEST = {
  default: ["מה ההבדל בין Past Simple ל-Present Perfect?", "תסביר לי את משפטי התנאי (if)", "בדוק לי את המשפט: I have went to school yesterday", "איך כותבים פסקת טיעון באנגלית?"],
  conversation: ["Hi! Let's talk about my weekend", "Can we talk about football?", "I want to practice ordering food", "Ask me about my favorite movie"],
};

type Opt = { id: string; name: string; subjectName?: string };

export function TutorClient({ topics, aiReady }: { topics: Opt[]; aiReady: boolean }) {
  const sp = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const initialTopic = topics.find((t) => t.id === sp.get("topic"))?.id ?? "";
  const [topicId, setTopicId] = useState(initialTopic);
  const [mode, setMode] = useState(MODES.some((m) => m.v === sp.get("mode")) ? sp.get("mode")! : "guided");
  const [convId, setConvId] = useState<string | null>(null);
  const [history, setHistory] = useState<{ id: string; title: string; updatedAt: string }[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const { messages, setMessages, send, streaming, stop, error, setError } = useChatStream({ kind: "tutor", mode, topicId, conversationId: convId, onConversation: setConvId });

  // "לא הבנתי" from a lesson deck: the slide text waits in sessionStorage and is sent once.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || !aiReady || sp.get("ask") !== "1") return;
    asked.current = true;
    let q: string | null = null;
    try {
      q = sessionStorage.getItem("lumen:ask");
      sessionStorage.removeItem("lumen:ask");
    } catch {}
    router.replace("/tutor");
    if (q) {
      setMode("guided");
      void send(q);
    }
  }, [aiReady, sp, router, send]);

  const refreshHistory = async () => {
    const r = await listConversations({ kind: "tutor" });
    if (r.ok) setHistory(r.data);
  };
  useEffect(() => {
    void refreshHistory();
  }, [convId]);

  const open = async (id: string) => {
    const r = await getConversation({ id });
    if (!r.ok) return toast({ tone: "error", title: r.error });
    setConvId(id);
    setMessages(r.data.messages);
    setMode(r.data.conversation.mode);
    setTopicId(r.data.conversation.topicId ?? "");
    setShowHistory(false);
  };
  const newChat = () => {
    setConvId(null);
    setMessages([]);
    setError(null);
  };
  const remove = async (id: string) => {
    await deleteConversation({ id });
    if (id === convId) newChat();
    void refreshHistory();
  };
  const save = async () => {
    if (!convId) return;
    const r = await saveConversationToLibrary({ id: convId });
    if (!r.ok) return toast({ tone: "error", title: r.error });
    toast({ tone: "success", title: "השיחה נשמרה בספרייה" });
    router.refresh();
  };

  const topicName = topics.find((t) => t.id === topicId)?.name;
  const chatTitle = history.find((h) => h.id === convId)?.title || messages.find((m) => m.role === "user")?.content || "";
  const initialQ = sp.get("q") ?? "";

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_260px] h-[calc(100dvh-10rem)] lg:h-[calc(100dvh-8.5rem)]">
      <div className="flex min-h-0 min-w-0 flex-col">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-subtle p-1 scrollbar-thin" role="tablist" aria-label="מצב הוראה">
            {MODES.map((m) => (
              <button key={m.v} role="tab" aria-selected={mode === m.v} title={m.hint} onClick={() => setMode(m.v)} className={cn("whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium", mode === m.v ? "bg-elevated shadow-sm" : "text-fg-muted hover:text-fg")}>
                {m.label}
              </button>
            ))}
          </div>
          <Select value={topicId} onChange={(e) => setTopicId(e.target.value)} className="h-9 w-auto max-w-56 text-sm" aria-label="נושא בפוקוס">
            <option value="">ללא נושא ספציפי</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.subjectName ? `${t.subjectName} · ` : ""}
                {t.name}
              </option>
            ))}
          </Select>
          <span className="flex-1" />
          <Button variant="ghost" size="sm" onClick={() => setShowHistory((s) => !s)} className="lg:hidden" aria-expanded={showHistory} aria-label="שיחות קודמות">
            <History className="h-4 w-4" /> <span className="max-sm:hidden">שיחות קודמות</span>
          </Button>
          {convId && chatTitle && (
            <Link href={`/english?topic=${encodeURIComponent((topicName ?? chatTitle).slice(0, 120))}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-fg-muted hover:bg-subtle hover:text-fg" title="מצגת לימוד על הנושא של השיחה">
              <Presentation className="h-4 w-4" /> <span className="hidden sm:inline">למצגת</span>
            </Link>
          )}
          {convId && (
            <Button variant="ghost" size="sm" onClick={save} title="שמירה בספרייה">
              <BookmarkPlus className="h-4 w-4" /> <span className="hidden sm:inline">שמירה</span>
            </Button>
          )}
          <Button variant="soft" size="sm" onClick={newChat}>
            <Plus className="h-4 w-4" /> שיחה חדשה
          </Button>
        </div>
        <p className="mb-3 text-xs text-fg-muted">{MODES.find((m) => m.v === mode)?.hint}</p>

        <div className="flex-1 min-h-0 overflow-y-auto pe-1 scrollbar-thin">
          {!aiReady ? (
            <Alert tone="warning" title="המורה מבוסס AI ואינו מוגדר">
              כדי להפעיל את המורה הוסיפו מפתח AI בעמוד מפתחות AI שבתפריט. בינתיים אפשר ללמוד עם הכרטיסיות, תרגול מתוך כרטיסיות, SAT Academy ואקדמיית הטריקים.
            </Alert>
          ) : (
            <ChatMessages
              messages={messages}
              streaming={streaming}
              empty={
                <div className="grid h-full place-items-center text-center px-4 py-10">
                  <div>
                    <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl hero-gradient text-white shadow-md">
                      <MessageCircle className="h-7 w-7" />
                    </span>
                    <h2 className="mt-4 text-lg font-semibold">{mode === "conversation" ? "Let's talk! 👋" : topicName ? `על מה ב"${topicName}" נלמד היום?` : "מה נלמד היום?"}</h2>
                    <p className="mt-1 text-sm text-fg-muted max-w-md">
                      {mode === "conversation"
                        ? "כתבו או דברו באנגלית (🎤). המורה עונה ברמה שלכם ומתקן טעויות בעברית. כתבו \"סיום\" לסיכום."
                        : "שאלו כל שאלה, צרפו דף עבודה או תמונה של תרגיל. המורה מכיר את הרמה שלכם ויתאים את ההסבר. אפשר גם לדבר 🎤 ולשמוע תשובה 🔊."}
                    </p>
                    <div className="mt-5 flex flex-wrap justify-center gap-2">
                      {(topicName
                        ? [`הסבר לי את ${topicName} מההתחלה`, `מה הטעויות הנפוצות ב${topicName}?`, `תן לי תרגיל ב${topicName}`]
                        : mode === "conversation" ? SUGGEST.conversation : SUGGEST.default
                      ).map((s) => (
                        <button key={s} onClick={() => send(s)} className="rounded-full border border-border px-3.5 py-1.5 text-sm hover:border-primary hover:text-primary">
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              }
            />
          )}
        </div>

        <div className="pt-3">
          <ChatError error={error} onClose={() => setError(null)} />
          {messages.length > 0 && !streaming && mode !== "conversation" && (
            <div className="mb-2 flex gap-1.5 overflow-x-auto scrollbar-thin">
              {QUICK.map((q) => (
                <button key={q.label} onClick={() => send(q.text)} className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-subtle px-3 py-1.5 text-xs hover:bg-muted">
                  <q.icon className="h-3.5 w-3.5" /> {q.label}
                </button>
              ))}
            </div>
          )}
          {aiReady && <ChatComposer onSend={send} streaming={streaming} onStop={stop} initial={initialQ} speechLang={mode === "conversation" ? "en-US" : "he-IL"} placeholder={mode === "conversation" ? "Write in English…" : "שאלה, תרגיל, או 'בדוק לי את המשפט הזה…'"} />}
          <p className="mt-1.5 text-center text-[11px] text-fg-subtle">
            <Sparkles className="inline h-3 w-3" /> AI עלול לטעות. בדקו מידע חשוב.
          </p>
        </div>
      </div>

      <aside className={cn("card p-3 min-h-0 overflow-y-auto scrollbar-thin", showHistory ? "fixed inset-x-4 top-20 bottom-24 z-30 lg:static" : "hidden lg:block")}>
        <div className="flex items-center justify-between px-1 mb-2">
          <span className="text-sm font-semibold">שיחות קודמות</span>
          <button className="lg:hidden text-xs text-fg-muted" onClick={() => setShowHistory(false)}>
            סגירה
          </button>
        </div>
        {history.length === 0 ? (
          <p className="px-1 text-xs text-fg-muted">עוד אין שיחות.</p>
        ) : (
          <ul className="space-y-0.5">
            {history.map((h) => (
              <li key={h.id} className={cn("group flex items-center rounded-lg", h.id === convId ? "bg-primary-soft" : "hover:bg-subtle")}>
                <button onClick={() => open(h.id)} className="flex-1 truncate px-2.5 py-2 text-start text-sm">
                  {h.title || "שיחה"}
                </button>
                <button onClick={() => remove(h.id)} className="p-2 text-fg-subtle opacity-0 group-hover:opacity-100 hover:text-danger" aria-label="מחיקת שיחה">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
