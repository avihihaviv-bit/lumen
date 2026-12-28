"use client";
import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "next/navigation";
import { saveLessonResult } from "@/server/actions/lessons";

/**
 * Listens to an embedded lesson deck (same origin only):
 * - "lumen-lesson": a finished deck's real score is saved as a result;
 * - "lumen-ask" ("לא הבנתי"): the slide goes to the AI tutor (kept in sessionStorage, not in the URL).
 */
export function useDeckMessages(onSaved: (pct: number) => void) {
  const router = useRouter();
  const toast = useToast();
  const saved = useRef("");
  const cb = useRef(onSaved);
  cb.current = onSaved;
  useEffect(() => {
    const onMsg = async (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { type?: string; id?: string; ok?: number; total?: number; finished?: boolean; lesson?: string; slide?: string };
      if (d?.type === "lumen-ask" && typeof d.slide === "string") {
        try {
          sessionStorage.setItem("lumen:ask", `לא הבנתי את השקף הזה בשיעור "${String(d.lesson ?? "").slice(0, 120)}":\n${d.slide.slice(0, 1500)}\n\nתסביר לי אותו בדרך אחרת, פשוט יותר, עם דוגמה משלך, ואז תבדוק אם הבנתי.`);
        } catch {}
        router.push("/tutor?ask=1");
        return;
      }
      if (d?.type !== "lumen-lesson" || !d.finished || !d.id || !d.total) return;
      const key = `${d.id}:${d.ok}/${d.total}`;
      if (saved.current === key) return;
      saved.current = key;
      const r = await saveLessonResult({ lessonId: d.id, ok: d.ok ?? 0, total: d.total });
      if (!r.ok) {
        // Not saved: the same result may be sent again.
        saved.current = "";
        toast({ tone: "error", title: "התוצאה לא נשמרה", body: r.error });
      } else {
        cb.current(r.data.pct);
        router.refresh();
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [router, toast]);
}
