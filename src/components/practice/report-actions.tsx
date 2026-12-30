"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/components/providers/i18n";
import { createFollowUp, retakeQuiz, setMistakeType } from "@/server/actions/practice";

export function ReportActions({ attemptId, quizId }: { attemptId: string; quizId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [loading, setLoading] = useState<string | null>(null);
  const follow = async () => {
    setLoading("f");
    const r = await createFollowUp({ attemptId });
    // On success the button stays busy until the quiz opens, so a second press can't start another one.
    if (!r.ok) {
      setLoading(null);
      return toast({ tone: "error", title: r.error });
    }
    router.push(`/practice/attempt/${r.data.attemptId}`);
  };
  const retake = async () => {
    setLoading("r");
    const r = await retakeQuiz({ quizId });
    // On success the button stays busy until the quiz opens, so a second press can't start another one.
    if (!r.ok) {
      setLoading(null);
      return toast({ tone: "error", title: r.error });
    }
    router.push(`/practice/attempt/${r.data.attemptId}`);
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={follow} disabled={!!loading} loading={loading === "f"}>
        <Target className="h-4 w-4" /> מבחן המשך ממוקד
      </Button>
      <Button variant="outline" onClick={retake} disabled={!!loading} loading={loading === "r"}>
        <RefreshCw className="h-4 w-4" /> לנסות שוב
      </Button>
    </div>
  );
}

export function MistakeSelect({ attemptId, questionId, value, source }: { attemptId: string; questionId: string; value: string | null; source: string | null }) {
  const { dict } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState(value ?? "");
  return (
    <label className="flex items-center gap-2 text-xs">
      <span className="text-fg-muted shrink-0">סוג הטעות{source === "ai" ? " (AI)" : source === "rule" ? " (הערכה)" : source === "user" ? " (שלך)" : ""}:</span>
      <Select
        value={v}
        onChange={async (e) => {
          const before = v;
          setV(e.target.value);
          const r = await setMistakeType({ attemptId, questionId, mistakeType: e.target.value as "knowledge" });
          if (!r.ok) {
            setV(before);
            return toast({ tone: "error", title: r.error });
          }
          router.refresh();
        }}
        className="h-8 text-xs w-auto"
      >
        <option value="" disabled>
          בחירה…
        </option>
        {Object.entries(dict.mistakes).map(([k, label]) => (
          <option key={k} value={k}>
            {label}
          </option>
        ))}
      </Select>
    </label>
  );
}
