"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Play, Sparkles, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { startSat, startTrickQuiz } from "@/server/actions/academies";
import type { SatDomain } from "@/content/sat";

export function SatStart({ domain, section, mode = "practice", label, aiReady, variant = "soft" }: { domain?: SatDomain; section?: "math" | "rw" | "all"; mode?: "practice" | "module"; label: string; aiReady?: boolean; variant?: "soft" | "primary" | "outline" }) {
  const router = useRouter();
  const toast = useToast();
  const [loading, setLoading] = useState<string | null>(null);
  const go = async (useAI: boolean) => {
    setLoading(useAI ? "ai" : "bank");
    const r = await startSat({ domain: domain ?? null, section: section ?? "all", mode, count: mode === "module" ? 27 : 8, useAI });
    // On success the button stays busy until the quiz opens, so a second press can't start another one.
    if (!r.ok) {
      setLoading(null);
      return toast({ tone: "error", title: r.error });
    }
    if (r.data.short) toast({ tone: "info", title: `נבחרו ${r.data.count} שאלות מהמאגר`, body: mode === "module" && !useAI ? "המאגר המובנה קטן ממודול מלא; הזמן הותאם למספר השאלות." : undefined });
    router.push(`/practice/attempt/${r.data.attemptId}`);
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant={variant} disabled={!!loading} onClick={() => go(false)} loading={loading === "bank"}>
        {mode === "module" ? <Timer className="h-4 w-4" /> : <Play className="h-4 w-4" />} {label}
      </Button>
      {aiReady && (
        <Button size="sm" variant="ghost" disabled={!!loading} onClick={() => go(true)} loading={loading === "ai"} title="השלמת שאלות חדשות בסגנון SAT עם AI">
          <Sparkles className="h-4 w-4" /> + שאלות AI
        </Button>
      )}
    </div>
  );
}

export function TrickQuizButton({ trickId, level, label }: { trickId: string; level: "easy" | "medium" | "hard" | "all"; label: string }) {
  const router = useRouter();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  return (
    <Button
      size="sm"
      variant={level === "all" ? "primary" : "outline"}
      loading={loading}
      onClick={async () => {
        setLoading(true);
        const r = await startTrickQuiz({ trickId, level });
        if (!r.ok) {
          setLoading(false);
          return toast({ tone: "error", title: r.error });
        }
        router.push(`/practice/attempt/${r.data.attemptId}`);
      }}
    >
      {label}
    </Button>
  );
}
