"use client";
import { useEffect, useState } from "react";
import { Pause, Play, Square, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { logStudySession } from "@/server/actions/schedule";
import { useI18n } from "@/components/providers/i18n";
import { useRouter } from "next/navigation";

type Opt = { id: string; name: string; subjectId?: string };
const KEY = "lumen.timer"; // UI convenience only — the session is persisted to the DB on stop.

type TimerState = { start: number; accumulated: number; running: boolean; subjectId: string; topicId: string; method: string };

export function StudyTimer({ subjects, topics }: { subjects: Opt[]; topics: Opt[] }) {
  const { dict } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [st, setSt] = useState<TimerState | null>(null);
  const [now, setNow] = useState(Date.now());
  const [subjectId, setSubjectId] = useState("");
  const [topicId, setTopicId] = useState("");
  const [method, setMethod] = useState("general");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = () => {
      try {
        const raw = localStorage.getItem(KEY);
        const v = raw ? (JSON.parse(raw) as Partial<TimerState>) : null;
        // A damaged record must not break the dashboard.
        const good = v && Number.isFinite(v.start) && Number.isFinite(v.accumulated);
        setSt(good ? { start: v.start!, accumulated: v.accumulated!, running: !!v.running, subjectId: String(v.subjectId ?? ""), topicId: String(v.topicId ?? ""), method: String(v.method ?? "general") } : null);
        setNow(Date.now());
      } catch {}
    };
    load();
    // Stopped or paused in another tab: the same here, so one session isn't saved twice.
    const other = (e: StorageEvent) => (e.key === KEY || e.key === null) && load();
    window.addEventListener("storage", other);
    return () => window.removeEventListener("storage", other);
  }, []);
  /** Changes the timer here and in the browser's memory. */
  const put = (v: TimerState | null) => {
    setSt(v);
    try {
      if (v) localStorage.setItem(KEY, JSON.stringify(v));
      else localStorage.removeItem(KEY);
    } catch {}
  };
  useEffect(() => {
    if (!st?.running) return;
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, [st?.running]);

  const elapsedMs = st ? st.accumulated + (st.running ? Math.max(0, now - st.start) : 0) : 0;
  const mm = Math.floor(elapsedMs / 60000);
  const ss = Math.floor((elapsedMs % 60000) / 1000);

  const start = () => put({ start: Date.now(), accumulated: 0, running: true, subjectId, topicId, method });
  const pause = () => st && put({ ...st, running: false, accumulated: st.accumulated + Date.now() - st.start });
  const resume = () => st && put({ ...st, running: true, start: Date.now() });
  const stop = async () => {
    if (!st) return;
    const minutes = Math.round(elapsedMs / 60000);
    // A timer that was forgotten on isn't ten hours of study.
    if (minutes > 600) {
      const real = Number(prompt("הטיימר רץ יותר מ-10 שעות. כמה דקות למדת באמת? (עד 600, או 0 כדי לא לשמור)", "60"));
      if (!Number.isFinite(real) || real < 0) return;
      if (real < 1) return put(null);
      return save(Math.min(600, Math.round(real)));
    }
    if (elapsedMs < 60000) {
      put(null);
      toast({ tone: "info", title: "המפגש קצר מדקה ולא נשמר" });
      return;
    }
    return save(minutes);
  };
  const save = async (minutes: number) => {
    if (!st) return;
    setSaving(true);
    const r = await logStudySession({
      // A subject or topic deleted meanwhile: the time is still saved, as general study.
      subjectId: subjects.some((s) => s.id === st.subjectId) ? st.subjectId : null,
      topicId: topics.some((t) => t.id === st.topicId) ? st.topicId : null,
      method: st.method,
      durationMinutes: minutes,
    });
    setSaving(false);
    if (r.ok) {
      put(null);
      toast({ tone: r.data.xp ? "xp" : "success", title: minutes === 1 ? "נשמרה דקת למידה אחת" : `נשמרו ${minutes} דקות למידה`, body: r.data.xp ? `+${r.data.xp} XP` : minutes < 5 ? "XP ניתן ממפגש של 5 דקות ומעלה" : undefined });
      router.refresh();
    } else toast({ tone: "error", title: r.error });
  };

  const filteredTopics = topics.filter((t) => !subjectId || t.subjectId === subjectId);

  return (
    <div className="card p-5">
      <div className="flex items-center gap-2.5 mb-4">
        <span className="grid place-items-center h-8 w-8 rounded-lg bg-accent-soft text-accent">
          <Timer className="h-4 w-4" />
        </span>
        <h2 className="font-semibold text-[15px]">טיימר למידה</h2>
      </div>
      {st ? (
        <div className="text-center">
          <div className="text-4xl font-bold tabular-nums tracking-tight" aria-live="off">
            {mm >= 60 && `${Math.floor(mm / 60)}:`}{String(mm % 60).padStart(2, "0")}:{String(ss).padStart(2, "0")}
          </div>
          <p className="text-xs text-fg-muted mt-1">
            {subjects.find((s) => s.id === st.subjectId)?.name ?? "למידה כללית"}
            {topics.some((t) => t.id === st.topicId) && ` · ${topics.find((t) => t.id === st.topicId)!.name}`}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {st.running ? (
              <Button variant="secondary" onClick={pause}>
                <Pause className="h-4 w-4" /> השהיה
              </Button>
            ) : (
              <Button variant="secondary" onClick={resume}>
                <Play className="h-4 w-4" /> המשך
              </Button>
            )}
            <Button onClick={stop} loading={saving}>
              <Square className="h-4 w-4" /> סיום ושמירה
            </Button>
          </div>
          <button type="button" onClick={() => (elapsedMs < 60000 || confirm("לבטל את המפגש בלי לשמור את הזמן?")) && put(null)} disabled={saving} className="hit mt-3 text-xs text-fg-muted hover:text-fg">
            ביטול בלי לשמור
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          <Select value={subjectId} onChange={(e) => (setSubjectId(e.target.value), setTopicId(""))} aria-label={dict.common.subject}>
            <option value="">{dict.common.noSubject}</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          {filteredTopics.length > 0 && (
            <Select value={topicId} onChange={(e) => setTopicId(e.target.value)} aria-label={dict.common.topic}>
              <option value="">כל הנושאים</option>
              {filteredTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          )}
          <Select value={method} onChange={(e) => setMethod(e.target.value)} aria-label="שיטת למידה">
            {(["general", "active_recall", "practice", "blurting", "feynman", "cornell", "reading"] as const).map((m) => (
              <option key={m} value={m}>
                {dict.methods[m]}
              </option>
            ))}
          </Select>
          <Button className="w-full" onClick={start}>
            <Play className="h-4 w-4" /> התחלת מפגש
          </Button>
        </div>
      )}
    </div>
  );
}
