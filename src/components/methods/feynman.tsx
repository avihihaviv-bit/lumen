"use client";
import { useRef, useState } from "react";
import { GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Textarea } from "@/components/ui/form";
import { Alert } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { ChatComposer, ChatError, ChatMessages, useChatStream } from "@/components/chat/chat-panel";
import { logMethodTime, submitFeynmanSelf } from "@/server/actions/methods";

export function FeynmanAI({ topicId, topicName }: { topicId: string | null; topicName: string | null }) {
  const [convId, setConvId] = useState<string | null>(null);
  const started = useRef(Date.now());
  const logged = useRef(false);
  const { messages, send, ask, back, streaming, stop, error, setError } = useChatStream({ kind: "feynman", topicId, conversationId: convId, onConversation: setConvId });
  const finish = async () => {
    if (!(await ask("סיכום"))) return;
    const sec = Math.round((Date.now() - started.current) / 1000);
    if (!logged.current && sec >= 60) {
      logged.current = true;
      const r = await logMethodTime({ method: "feynman", topicId, durationSec: Math.min(36000, sec) });
      if (!r.ok) logged.current = false;
    }
  };
  return (
    <div className="card p-5">
      <div className="max-h-[55vh] min-h-48 overflow-y-auto pe-1 scrollbar-thin mb-3">
        <ChatMessages
          messages={messages}
          streaming={streaming}
          assistantName="התלמיד"
          empty={
            <div className="py-8 text-center">
              <GraduationCap className="mx-auto h-10 w-10 text-primary" />
              <p className="mt-3 font-medium">הסבירו לי את {topicName ? `"${topicName}"` : "הנושא"} — אני לא מכיר אותו בכלל.</p>
              <p className="mt-1 text-sm text-fg-muted">אשאל שאלות כמו תלמיד סקרן. כשתסיימו, לחצו על &quot;סיכום ומשוב&quot;.</p>
            </div>
          }
        />
      </div>
      <ChatError error={error} onClose={() => setError(null)} />
      <ChatComposer back={back} onSend={send} streaming={streaming} onStop={stop} allowFiles={false} placeholder="הסבירו במילים פשוטות…" />
      {messages.length >= 4 && (
        <Button variant="soft" className="mt-3" onClick={finish} disabled={streaming}>
          סיכום ומשוב
        </Button>
      )}
    </div>
  );
}

export function FeynmanSelf({ topicId, topicName }: { topicId: string | null; topicName: string | null }) {
  const toast = useToast();
  const started = useRef(Date.now());
  const [text, setText] = useState("");
  const [c, setC] = useState({ simple: false, example: false, why: false, noJargon: false, gapsFound: "" });
  const [done, setDone] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const save = async () => {
    setLoading(true);
    const r = await submitFeynmanSelf({ topicId, explanation: text, checklist: c, durationSec: Math.min(36000, Math.round((Date.now() - started.current) / 1000)) });
    setLoading(false);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    setDone(r.data.score);
    started.current = Date.now();
    if (r.data.xp) toast({ tone: "xp", title: `+${r.data.xp} XP` });
  };
  return (
    <div className="card p-5 space-y-4">
      <Alert tone="warning" title="גרסה ללא AI">בלי AI אין &quot;תלמיד&quot; ששואל שאלות — במקום זה תכתבו הסבר ותבדקו אותו מול רשימת בדיקה.</Alert>
      <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={`הסבירו את ${topicName ?? "הנושא"} כאילו אתם מלמדים ילד בן 12…`} className="min-h-56" dir="auto" aria-label="ההסבר שלי" />
      <div className="space-y-2">
        <Checkbox checked={c.simple} onChange={(v) => setC({ ...c, simple: v })} label="השתמשתי במילים פשוטות" />
        <Checkbox checked={c.example} onChange={(v) => setC({ ...c, example: v })} label="נתתי דוגמה או אנלוגיה" />
        <Checkbox checked={c.why} onChange={(v) => setC({ ...c, why: v })} label='הסברתי "למה", לא רק "מה"' />
        <Checkbox checked={c.noJargon} onChange={(v) => setC({ ...c, noJargon: v })} label="כל מונח מקצועי הוסבר" />
      </div>
      <Textarea value={c.gapsFound} onChange={(e) => setC({ ...c, gapsFound: e.target.value })} placeholder="איפה נתקעתי? מה לא הצלחתי להסביר? (אלה הדברים לחזור עליהם)" className="min-h-20" dir="auto" aria-label="פערים" />
      <Button onClick={save} loading={loading} disabled={text.trim().length < 20}>
        שמירה
      </Button>
      {done !== null && <Alert tone="success" title={`נשמר · ציון עצמי ${done}/100`}>{c.gapsFound ? "חזרו על הפערים שרשמתם ונסו להסביר שוב מחר." : "נסו להסביר שוב בעוד כמה ימים כדי לבדוק שההבנה נשמרה."}</Alert>}
    </div>
  );
}
