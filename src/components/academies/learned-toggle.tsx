"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { setTrickLearned } from "@/server/actions/academies";

export function LearnedToggle({ trickId, learned }: { trickId: string; learned: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState(learned);
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={v ? "soft" : "outline"}
      size="sm"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        const r = await setTrickLearned({ trickId, learned: !v });
        setBusy(false);
        if (!r.ok) return toast({ tone: "error", title: r.error });
        setV(!v);
        if (r.data.xp) toast({ tone: "xp", title: `+${r.data.xp} XP`, body: "טריק חדש בארגז הכלים" });
        router.refresh();
      }}
      aria-pressed={v}
    >
      <Check className="h-4 w-4" /> {v ? "למדתי ✓" : "סימון כנלמד"}
    </Button>
  );
}
