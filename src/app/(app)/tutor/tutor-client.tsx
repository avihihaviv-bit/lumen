"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowDown, BookmarkPlus, BookOpen, History, Plus, Search, Trash2, Sparkles, Lightbulb, ListChecks, FileText, Baby, PenLine, Languages, Presentation, Target, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { Alert } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { ChatComposer, ChatError, ChatMessages, useChatStream } from "@/components/chat/chat-panel";
import { deleteConversation, getConversation, listConversations, saveConversationToLibrary } from "@/server/actions/conversations";

const MODES = [
  { v: "guided", emoji: "🧭", label: "מודרך", hint: "שאלות מכוונות במקום תשובות מוכנות, כדי שתגיעו לתשובה בעצמכם" },
  { v: "quick", emoji: "⚡", label: "מהיר", hint: "תשובה קצרה וישירה" },
  { v: "detailed", emoji: "📚", label: "מפורט", hint: "הסבר מעמיק עם דוגמאות" },
  { v: "steps", emoji: "🪜", label: "שלב-שלב", hint: "שלב אחד בכל פעם, עם מיני-תרגיל" },
  { v: "practice", emoji: "✏️", label: "תרגול", hint: "תרגיל, בדיקה, ועוד תרגיל" },
  { v: "exam", emoji: "📝", label: "מבחן", hint: "שאלות ברמת מבחן, וציון בסוף" },
  { v: "conversation", emoji: "🗣️", label: "שיחה באנגלית", hint: "מדברים באנגלית ברמה שלכם ומקבלים תיקונים בעברית (אפשר גם בקול 🎤)" },
];

const QUICK = [
  { icon: Baby, label: "הסבר פשוט יותר", text: "תוכל להסביר את זה בצורה פשוטה יותר, עם דוגמה מהחיים שלי?" },
  { icon: Lightbulb, label: "עוד דוגמה", text: "תן לי עוד 2 דוגמאות, ואם יש אנגלית, עם תרגום." },
  { icon: Target, label: "בחן אותי", text: "בחן אותי: 3 שאלות קצרות על מה שלמדנו, אחת בכל פעם. אל תגלה את התשובה לפני שאני עונה." },
  { icon: PenLine, label: "תרגיל", text: "תן לי תרגיל אחד לבדיקה עצמית בנושא הזה." },
  { icon: ListChecks, label: "שלבי פתרון", text: "תראה לי פתרון מלא שלב אחר שלב." },
  { icon: Languages, label: "תרגום", text: "תרגם לעברית את המשפטים באנגלית מההודעה האחרונה שלך." },
  { icon: FileText, label: "סיכום", text: "סכם לי את מה שלמדנו בנקודות קצרות, עם הכלל והדוגמה לכל נקודה." },
];

const SUGGEST = {
  default: [
    { emoji: "🇬🇧", text: "מה ההבדל בין Past Simple ל-Present Perfect?" },
    { emoji: "📐", text: "תסביר לי איך פותרים משוואה עם שברים" },
    { emoji: "⚛️", text: "מה ההבדל בין מסה למשקל?" },
    { emoji: "✍️", text: "בדוק לי את המשפט: I have went to school yesterday" },
  ],
  conversation: [
    { emoji: "🏖️", text: "Hi! Let's talk about my weekend" },
    { emoji: "⚽", text: "Can we talk about football?" },
    { emoji: "🍕", text: "I want to practice ordering food" },
    { emoji: "🎬", text: "Ask me about my favorite movie" },
  ],
};

type Opt = { id: string; name: string; subjectName?: string };
type Conv = { id: string; title: string; updatedAt: string };

/** Groups conversations by how recent they are. */
function groupByDate(items: Conv[]) {
  const day = 864e5;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const t0 = start.getTime();
  const groups: { label: string; items: Conv[] }[] = [
    { label: "היום", items: [] },
    { label: "אתמול", items: [] },
    { label: "השבוע", items: [] },
    { label: "קודם", items: [] },
  ];
  for (const c of items) {
    const t = new Date(c.updatedAt).getTime();
    groups[t >= t0 ? 0 : t >= t0 - day ? 1 : t >= t0 - 6 * day ? 2 : 3].items.push(c);
  }
  return groups.filter((g) => g.items.length);
}

export function TutorClient({ topics, aiReady }: { topics: Opt[]; aiReady: boolean }) {
  const sp = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const initialTopic = topics.find((t) => t.id === sp.get("topic"))?.id ?? "";
  const [topicId, setTopicId] = useState(initialTopic);
  const [mode, setMode] = useState(MODES.some((m) => m.v === sp.get("mode")) ? sp.get("mode")! : "guided");
  const [convId, setConvId] = useState<string | null>(null);
  const [history, setHistory] = useState<Conv[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [query, setQuery] = useState("");
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  const { messages, setMessages, send, ask, back, streaming, stop, error, setError } = useChatStream({ kind: "tutor", mode, topicId, conversationId: convId, onConversation: setConvId });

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
      void ask(q);
    }
  }, [aiReady, sp, router, ask]);

  const refreshHistory = async () => {
    const r = await listConversations({ kind: "tutor" });
    if (r.ok) setHistory(r.data);
  };
  // The list also follows the order: the conversation being answered moves to the top.
  useEffect(() => {
    if (!streaming) void refreshHistory();
  }, [convId, streaming]);

  // The history drawer on phones closes with Escape.
  useEffect(() => {
    if (!showHistory) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setShowHistory(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showHistory]);

  const open = async (id: string) => {
    stop();
    setError(null);
    const r = await getConversation({ id });
    if (!r.ok) return toast({ tone: "error", title: r.error });
    setConvId(id);
    setMessages(r.data.messages);
    setMode(MODES.some((m) => m.v === r.data.conversation.mode) ? r.data.conversation.mode : "guided");
    setTopicId(topics.some((t) => t.id === r.data.conversation.topicId) ? r.data.conversation.topicId! : "");
    setShowHistory(false);
  };
  const newChat = () => {
    stop();
    setConvId(null);
    setMessages([]);
    setError(null);
    setShowHistory(false);
  };
  const remove = async (id: string) => {
    setConfirmDel(null);
    const r = await deleteConversation({ id });
    if (!r.ok) return toast({ tone: "error", title: r.error });
    if (id === convId) newChat();
    void refreshHistory();
    toast({ tone: "info", title: "השיחה נמחקה" });
  };
  const save = async () => {
    if (!convId) return;
    const r = await saveConversationToLibrary({ id: convId });
    if (!r.ok) return toast({ tone: "error", title: r.error });
    toast({ tone: "success", title: "השיחה נשמרה בספרייה" });
    router.refresh();
  };
  // A cut-off answer: send the same question again.
  const retry = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUser) return;
    setMessages((m) => m.slice(0, m.lastIndexOf(lastUser)));
    setError(null);
    void ask(lastUser.content, lastUser.files);
  };

  const modeInfo = MODES.find((m) => m.v === mode)!;
  const topicName = topics.find((t) => t.id === topicId)?.name;
  const chatTitle = history.find((h) => h.id === convId)?.title || messages.find((m) => m.role === "user")?.content || "";
  const initialQ = sp.get("q") ?? "";
  const groups = useMemo(() => groupByDate(history.filter((h) => !query.trim() || (h.title || "").toLowerCase().includes(query.trim().toLowerCase()))), [history, query]);
  const suggestions = topicName
    ? [
        { emoji: "📖", text: `הסבר לי את ${topicName} מההתחלה` },
        { emoji: "⚠️", text: `מה הטעויות הנפוצות ב${topicName}?` },
        { emoji: "✏️", text: `תן לי תרגיל ב${topicName}` },
        { emoji: "🎯", text: `בחן אותי ב${topicName}` },
      ]
    : mode === "conversation"
      ? SUGGEST.conversation
      : SUGGEST.default;

  return (
    <div className="grid h-[calc(100dvh-10rem)] grid-cols-1 gap-5 lg:h-[calc(100dvh-8.5rem)] lg:grid-cols-[1fr_270px]">
      <div className="flex min-h-0 min-w-0 flex-col">
        <h1 className="sr-only">מורה פרטי AI</h1>
        {/* Top bar: topic, actions */}
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <label className="relative flex items-center">
            <BookOpen className="pointer-events-none absolute start-2.5 h-4 w-4 text-fg-muted" aria-hidden />
            <Select value={topicId} onChange={(e) => setTopicId(e.target.value)} className="h-9 w-auto max-w-60 ps-8 text-sm" aria-label="נושא בפוקוס">
              <option value="">כל הנושאים</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.subjectName ? `${t.subjectName} · ` : ""}
                  {t.name}
                </option>
              ))}
            </Select>
          </label>
          <span className="flex-1" />
          <Button variant="ghost" size="sm" onClick={() => setShowHistory(true)} className="lg:hidden" aria-expanded={showHistory} aria-label="שיחות קודמות">
            <History className="h-4 w-4" /> <span className="max-sm:hidden">שיחות קודמות</span>
          </Button>
          {convId && chatTitle && (
            <Link href={`/english?topic=${encodeURIComponent((topicName ?? chatTitle).slice(0, 120))}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-fg-muted hover:bg-subtle hover:text-fg" title="מצגת לימוד על הנושא של השיחה" aria-label="מצגת על הנושא">
              <Presentation className="h-4 w-4" /> <span className="hidden sm:inline">למצגת</span>
            </Link>
          )}
          {convId && (
            <Button variant="ghost" size="sm" onClick={save} title="שמירה בספרייה" aria-label="שמירה בספרייה">
              <BookmarkPlus className="h-4 w-4" /> <span className="hidden sm:inline">שמירה</span>
            </Button>
          )}
          {messages.length > 0 && (
            <Button variant="soft" size="sm" onClick={newChat}>
              <Plus className="h-4 w-4" /> שיחה חדשה
            </Button>
          )}
        </div>

        {/* Mode chips (compact once the chat started) */}
        {messages.length > 0 && (
          <div className="mb-2 flex items-center gap-2">
            <div className="flex min-w-0 gap-1 overflow-x-auto scrollbar-thin" role="group" aria-label="מצב הוראה">
              {MODES.map((m) => (
                <button key={m.v} type="button" aria-pressed={mode === m.v} title={m.hint} onClick={() => setMode(m.v)} className={cn("flex items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors", mode === m.v ? "border-primary bg-primary-soft text-primary" : "border-transparent text-fg-muted hover:bg-subtle hover:text-fg")}>
                  <span aria-hidden>{m.emoji}</span> {m.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div
          ref={scroller}
          onScroll={(e) => {
            const el = e.currentTarget;
            setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 140);
          }}
          className="relative min-h-0 flex-1 overflow-y-auto pe-1 scrollbar-thin"
        >
          {!aiReady ? (
            <Alert tone="warning" title="המורה מבוסס AI ואינו מוגדר">
              כדי להפעיל את המורה הוסיפו מפתח AI בעמוד מפתחות AI שבתפריט. בינתיים אפשר ללמוד עם הכרטיסיות, תרגול מתוך כרטיסיות, הלימוד החכם, SAT Academy ואקדמיית הטריקים.
            </Alert>
          ) : (
            <ChatMessages
              messages={messages}
              streaming={streaming}
              onRetry={retry}
              assistantName="המורה של Lumen"
              empty={
                <div className="mx-auto max-w-2xl px-1 py-6 text-center sm:py-10">
                  <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl hero-gradient text-3xl shadow-[var(--shadow-lg)]" aria-hidden>
                    {modeInfo.emoji}
                  </span>
                  <h2 className="mt-4 text-2xl font-extrabold tracking-tight">{mode === "conversation" ? "Let's talk! 👋" : topicName ? `על מה ב"${topicName}" נלמד היום?` : "היי! מה נלמד היום?"}</h2>
                  <p className="mx-auto mt-1.5 max-w-md text-sm text-fg-muted">
                    {mode === "conversation" ? "כתבו או דברו באנגלית 🎤. המורה עונה ברמה שלכם ומתקן טעויות בעברית. כתבו \"סיום\" לסיכום." : "שאלו כל שאלה, צרפו דף עבודה או תמונה של תרגיל 📎, או דברו 🎤. המורה מכיר את הרמה שלכם."}
                  </p>

                  <p className="mt-7 mb-2 text-start text-xs font-semibold text-fg-muted">איך ללמד אותך?</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="מצב הוראה">
                    {MODES.map((m) => (
                      <button key={m.v} type="button" aria-pressed={mode === m.v} onClick={() => setMode(m.v)} className={cn("rounded-2xl border p-3 text-start transition-all hover:-translate-y-0.5", mode === m.v ? "border-primary bg-primary-soft shadow-sm" : "border-border bg-elevated hover:border-primary/40", m.v === "conversation" && "col-span-2 sm:col-span-1")}>
                        <span className="text-xl" aria-hidden>{m.emoji}</span>
                        <p className={cn("mt-1 text-sm font-semibold", mode === m.v && "text-primary")}>{m.label}</p>
                        <p className="line-clamp-2 text-[11px] leading-snug text-fg-muted">{m.hint}</p>
                      </button>
                    ))}
                  </div>

                  <p className="mt-6 mb-2 text-start text-xs font-semibold text-fg-muted">אפשר להתחיל מכאן</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {suggestions.map((s) => (
                      <button key={s.text} type="button" onClick={() => ask(s.text)} className="group flex items-center gap-3 rounded-2xl border border-border bg-elevated p-3 text-start text-sm transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-[var(--shadow-md)]">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-subtle text-lg" aria-hidden>{s.emoji}</span>
                        <span className="flex-1" dir="auto">{s.text}</span>
                      </button>
                    ))}
                  </div>
                </div>
              }
            />
          )}
        </div>

        <div className="relative pt-3">
          {!atBottom && messages.length > 0 && (
            <button type="button" onClick={() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })} className="animate-in absolute -top-11 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full border border-border bg-elevated px-3 py-1.5 text-xs font-medium shadow-[var(--shadow-md)] hover:bg-subtle">
              <ArrowDown className="h-3.5 w-3.5" /> {streaming ? "התשובה ממשיכה למטה" : "לסוף השיחה"}
            </button>
          )}
          <ChatError error={error} onClose={() => setError(null)} />
          {messages.length > 0 && !streaming && mode !== "conversation" && (
            <div className="mb-2 flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-thin">
              {QUICK.map((q) => (
                <button key={q.label} type="button" onClick={() => ask(q.text)} className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-elevated px-3 py-1.5 text-xs font-medium transition-colors hover:border-primary hover:text-primary">
                  <q.icon className="h-3.5 w-3.5" /> {q.label}
                </button>
              ))}
            </div>
          )}
          {aiReady && <ChatComposer back={back} onSend={send} streaming={streaming} onStop={stop} initial={initialQ} speechLang={mode === "conversation" ? "en-US" : "he-IL"} placeholder={mode === "conversation" ? "Write in English…" : `${modeInfo.emoji} ${modeInfo.label}: שאלה, תרגיל, או "בדוק לי את המשפט…"`} />}
          <p className="mt-1.5 text-center text-[11px] text-fg-subtle">
            <Sparkles className="inline h-3 w-3" /> AI עלול לטעות, אז כדאי לבדוק מידע חשוב. <span className="max-sm:hidden">· Enter לשליחה, Shift+Enter לשורה חדשה</span>
          </p>
        </div>
      </div>

      {/* History: a side panel on desktop, a drawer on phones */}
      {showHistory && <div className="fixed inset-0 z-30 bg-black/40 backdrop-blur-[2px] lg:hidden" onClick={() => setShowHistory(false)} aria-hidden />}
      <aside
        aria-label="שיחות קודמות"
        className={cn("card flex min-h-0 flex-col p-3", showHistory ? "animate-in fixed inset-x-3 top-16 bottom-20 z-40 shadow-[var(--shadow-lg)] lg:static lg:shadow-none" : "hidden lg:flex")}
      >
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="font-semibold">שיחות קודמות</span>
          <button className="grid h-8 w-8 place-items-center rounded-lg text-fg-muted hover:bg-subtle lg:hidden" onClick={() => setShowHistory(false)} aria-label="סגירה">
            <X className="h-4 w-4" />
          </button>
        </div>
        <Button variant="soft" size="sm" onClick={newChat} className="mb-2 w-full">
          <Plus className="h-4 w-4" /> שיחה חדשה
        </Button>
        {history.length > 4 && (
          <label className="relative mb-2 block">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-subtle" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="חיפוש בשיחות" aria-label="חיפוש בשיחות" className="h-8 w-full rounded-lg border border-border bg-bg ps-8 pe-2 text-sm focus:border-primary focus:outline-none" />
          </label>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
          {history.length === 0 ? (
            <p className="px-1 pt-2 text-center text-xs text-fg-muted">עוד אין שיחות. כל שיחה נשמרת כאן אוטומטית.</p>
          ) : groups.length === 0 ? (
            <p className="px-1 pt-2 text-center text-xs text-fg-muted">לא נמצאו שיחות.</p>
          ) : (
            groups.map((g) => (
              <div key={g.label} className="mb-3">
                <p className="mb-1 px-2 text-[11px] font-semibold text-fg-subtle">{g.label}</p>
                <ul className="space-y-0.5">
                  {g.items.map((h) => (
                    <li key={h.id} className={cn("group flex items-center rounded-lg", h.id === convId ? "bg-primary-soft text-primary" : "hover:bg-subtle")}>
                      {confirmDel === h.id ? (
                        <div className="flex w-full items-center gap-1 px-2 py-1.5 text-xs">
                          <span className="flex-1 font-medium text-danger">למחוק את השיחה?</span>
                          <button onClick={() => remove(h.id)} className="rounded-md bg-danger px-2 py-1 font-semibold text-white">מחיקה</button>
                          <button onClick={() => setConfirmDel(null)} className="rounded-md px-2 py-1 hover:bg-muted">ביטול</button>
                        </div>
                      ) : (
                        <>
                          <button onClick={() => open(h.id)} className="flex-1 truncate px-2.5 py-2 text-start text-sm" aria-current={h.id === convId ? "true" : undefined}>
                            {h.title || "שיחה"}
                          </button>
                          <button onClick={() => setConfirmDel(h.id)} className="p-2 text-fg-subtle hover:text-danger focus:opacity-100 lg:opacity-0 lg:group-hover:opacity-100 [@media(hover:none)]:opacity-100" aria-label={`מחיקת השיחה ${h.title || ""}`}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
