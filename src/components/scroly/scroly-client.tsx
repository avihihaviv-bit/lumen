"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Coffee, Save, Rows3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Switch } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { updatePreferences } from "@/server/actions/prefs";
import { logScrollMinutes } from "@/server/actions/scroly";
import type { ScrolySettings } from "@/db/schema";
import { BreakModal } from "./break-modal";

export function TakeBreakButton() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <Link href="/scroly/feed" className="inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-6 text-base font-medium text-primary-fg shadow-sm hover:bg-primary-hover">
        <Rows3 className="h-4 w-4" /> פיד למידה
      </Link>
      <Button size="lg" variant="outline" onClick={() => setOpen(true)}>
        <Coffee className="h-4 w-4" /> הפסקה קצרה
      </Button>
      <BreakModal open={open} onClose={() => setOpen(false)} onDone={() => router.refresh()} />
    </>
  );
}

export function ScrollLogForm({ today, initial }: { today: string; initial: number }) {
  const [v, setV] = useState(initial);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const toast = useToast();
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        const r = await logScrollMinutes({ date: today, minutes: v });
        setSaving(false);
        if (!r.ok) return toast({ tone: "error", title: r.error });
        toast({ tone: "success", title: "נשמר" });
        router.refresh();
      }}
    >
      <Field label="דקות גלילה היום (לפי Screen Time / Digital Wellbeing)" className="flex-1">
        <Input type="number" min={0} max={1440} value={v} onChange={(e) => setV(Number(e.target.value) || 0)} />
      </Field>
      <Button type="submit" loading={saving} variant="secondary">
        <Save className="h-4 w-4" /> שמירה
      </Button>
    </form>
  );
}

export function ScrolySettingsForm({ initial }: { initial: ScrolySettings }) {
  const [s, setS] = useState(initial);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const save = async () => {
    setSaving(true);
    const r = await updatePreferences({ scroly: s });
    setSaving(false);
    if (!r.ok) return toast({ tone: "error", title: Object.values(r.fieldErrors ?? {})[0] ?? r.error });
    toast({ tone: "success", title: "ההגדרות נשמרו" });
    router.refresh();
  };
  return (
    <div className="space-y-4">
      <Switch checked={s.enabled} onChange={(v) => setS({ ...s, enabled: v })} label="תזכורות Scroll to Learn" description="הצעה להפסקת למידה קצרה כל פרק זמן קבוע" />
      <div className="grid grid-cols-2 gap-3">
        <Field label="כל כמה דקות">
          <Input type="number" min={5} max={180} value={s.intervalMinutes} onChange={(e) => setS({ ...s, intervalMinutes: Number(e.target.value) || 20 })} />
        </Field>
        <Field label="יעד גלילה יומי מקסימלי (דק׳)">
          <Input type="number" min={0} max={1440} value={s.dailyScrollLimitMinutes} onChange={(e) => setS({ ...s, dailyScrollLimitMinutes: Number(e.target.value) || 0 })} />
        </Field>
        <Field label="שעות שקטות — מ-">
          <Input type="time" value={s.quietStart} onChange={(e) => setS({ ...s, quietStart: e.target.value })} />
        </Field>
        <Field label="עד">
          <Input type="time" value={s.quietEnd} onChange={(e) => setS({ ...s, quietEnd: e.target.value })} />
        </Field>
      </div>
      <Button onClick={save} loading={saving}>
        שמירה
      </Button>
    </div>
  );
}
