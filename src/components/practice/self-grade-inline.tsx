"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { selfGrade } from "@/server/actions/practice";

export function SelfGradeInline({ attemptId, questionId }: { attemptId: string; questionId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const grade = async (score: 0 | 0.5 | 1) => {
    setBusy(true);
    const r = await selfGrade({ attemptId, questionId, score });
    setBusy(false);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    router.refresh();
  };
  return (
    <div className="rounded-lg bg-warning-soft/60 p-3">
      <p className="text-xs mb-2">השוו לתשובה לדוגמה ודרגו את עצמכם:</p>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => grade(0)}>לא ידעתי</Button>
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => grade(0.5)}>חלקית</Button>
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => grade(1)}>צדקתי</Button>
      </div>
    </div>
  );
}
