"use client";
import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { ChatComposer, ChatError, ChatMessages, useChatStream } from "@/components/chat/chat-panel";

export function CoachChat() {
  const [convId, setConvId] = useState<string | null>(null);
  const { messages, send, ask, back, streaming, stop, error, setError } = useChatStream({ kind: "coach", conversationId: convId, onConversation: setConvId });
  return (
    <div className="flex flex-col">
      <div className="max-h-[480px] overflow-y-auto pe-1 scrollbar-thin mb-3">
        <ChatMessages
          messages={messages}
          streaming={streaming}
          assistantName="המאמן"
          empty={
            <div className="py-6 text-center">
              <MessageCircle className="mx-auto h-8 w-8 text-primary" />
              <p className="mt-2 text-sm text-fg-muted">שאלו את המאמן כל דבר על הלמידה שלכם. הוא רואה את התוכנית, המבחנים והתוצאות.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {["אני עייף/ה היום, מה המינימום שכדאי לעשות?", "בנה לי תוכנית עד המבחן הבא", "איך ללמוד היסטוריה בצורה יעילה יותר?"].map((s) => (
                  <button key={s} type="button" disabled={streaming} onClick={() => ask(s)} className="rounded-full border border-border px-3 py-1.5 text-xs hover:border-primary hover:text-primary">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          }
        />
      </div>
      <ChatError error={error} onClose={() => setError(null)} />
      <ChatComposer back={back} onSend={send} streaming={streaming} onStop={stop} allowFiles={false} placeholder="שאלה למאמן…" />
    </div>
  );
}
