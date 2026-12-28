"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { moveProvider, resetKeyHealth, setProviderEnabled, testProvider } from "@/server/actions/ai-admin";

type Id = "anthropic" | "gemini" | "groq" | "openrouter";

export function ProviderControls({ id, enabled, first, last, configured }: { id: Id; enabled: boolean; first: boolean; last: boolean; configured: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (name: string, fn: () => Promise<{ ok: boolean; error?: string } & Record<string, unknown>>) => {
    setBusy(name);
    const r = await fn();
    setBusy(null);
    if (!r.ok) toast({ tone: "error", title: r.error ?? "הפעולה נכשלה" });
    router.refresh();
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="icon" variant="ghost" disabled={first || !!busy} onClick={() => run("up", () => moveProvider({ id, dir: "up" }))} aria-label="העלאה בסדר העדיפות">
        <ArrowUp className="h-4 w-4" />
      </Button>
      <Button size="icon" variant="ghost" disabled={last || !!busy} onClick={() => run("down", () => moveProvider({ id, dir: "down" }))} aria-label="הורדה בסדר העדיפות">
        <ArrowDown className="h-4 w-4" />
      </Button>
      <div className="w-36">
        <Switch checked={enabled} onChange={(v) => run("toggle", () => setProviderEnabled({ id, enabled: v }))} label={enabled ? "פעיל" : "מושבת"} />
      </div>
      <Button
        size="sm"
        variant="outline"
        disabled={!configured || !!busy}
        loading={busy === "test"}
        onClick={async () => {
          setBusy("test");
          const r = await testProvider({ id });
          setBusy(null);
          if (!r.ok) toast({ tone: "error", title: r.error });
          else toast({ tone: r.data.ok ? "success" : "error", title: r.data.ok ? "הספק עובד" : "הבדיקה נכשלה", body: r.data.message });
          router.refresh();
        }}
      >
        <Play className="h-3.5 w-3.5" /> בדיקה
      </Button>
    </div>
  );
}

export function ResetKey({ keyId }: { keyId?: string }) {
  const toast = useToast();
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        const r = await resetKeyHealth({ keyId });
        if (!r.ok) return toast({ tone: "error", title: r.error });
        router.refresh();
      }}
      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
    >
      <RotateCcw className="h-3 w-3" /> {keyId ? "איפוס" : "איפוס כל המפתחות"}
    </button>
  );
}
