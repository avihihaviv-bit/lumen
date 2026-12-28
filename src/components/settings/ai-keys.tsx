"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ExternalLink, KeyRound, Play, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { deleteMyKey, saveMyKey, testMyKey } from "@/server/actions/ai-keys";

type Id = "gemini" | "groq" | "openrouter" | "anthropic";
const PROVIDERS: { id: Id; name: string; url: string; hint: string; free?: boolean }[] = [
  { id: "gemini", name: "Google Gemini", url: "https://aistudio.google.com/apikey", hint: "מתחיל ב-AIza…", free: true },
  { id: "groq", name: "Groq", url: "https://console.groq.com/keys", hint: "מתחיל ב-gsk_…", free: true },
  { id: "openrouter", name: "OpenRouter", url: "https://openrouter.ai/keys", hint: "מתחיל ב-sk-or-…" },
];

const OLD: typeof PROVIDERS = [{ id: "anthropic", name: "Anthropic", url: "https://console.anthropic.com/settings/keys", hint: "מתחיל ב-sk-ant-…" }];

export function AIKeysCard({ saved }: { saved: { provider: string; last4: string }[] }) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const save = async (id: Id) => {
    setBusy(`save-${id}`);
    const r = await saveMyKey({ provider: id, key: values[id] ?? "" });
    setBusy(null);
    if (!r.ok) return toast({ tone: "error", title: r.fieldErrors?.key ?? r.error });
    setValues((v) => ({ ...v, [id]: "" }));
    router.refresh();
    // Check it right away so the user knows it works.
    setBusy(`test-${id}`);
    const t = await testMyKey({ provider: id });
    setBusy(null);
    if (!t.ok) toast({ tone: "info", title: "המפתח נשמר, אבל לא נבדק", body: t.error });
    else toast({ tone: t.data.ok ? "success" : "error", title: t.data.ok ? "המפתח נשמר ועובד" : "המפתח נשמר, אבל הבדיקה נכשלה", body: t.data.message });
  };
  const test = async (id: Id) => {
    setBusy(`test-${id}`);
    const t = await testMyKey({ provider: id });
    setBusy(null);
    if (!t.ok) return toast({ tone: "error", title: t.error });
    toast({ tone: t.data.ok ? "success" : "error", title: t.data.ok ? "עובד" : "הבדיקה נכשלה", body: t.data.message });
  };
  const remove = async (id: Id) => {
    if (!confirm("למחוק את המפתח? תכונות ה-AI שתלויות בו יפסיקו לעבוד עד שיתווסף מפתח אחר.")) return;
    setBusy(`del-${id}`);
    const r = await deleteMyKey({ provider: id });
    setBusy(null);
    if (!r.ok) return toast({ tone: "error", title: r.error });
    toast({ tone: "success", title: "המפתח נמחק" });
    router.refresh();
  };

  return (
    <Card className="lg:col-span-2" id="ai-keys">
      <CardHeader title="מפתחות AI" subtitle="המפתח שלך משמש רק לבקשות שלך. אפשר מפתח אחד או כמה — אם אחד נתקע, עוברים אוטומטית לבא." icon={<KeyRound className="h-4 w-4" />} />
      <div className="grid gap-3 md:grid-cols-2">
        {/* A key that was saved for a provider that isn't offered any more can still be tested and removed. */}
        {[...PROVIDERS, ...OLD.filter((o) => saved.some((s) => s.provider === o.id))].map((p) => {
          const s = saved.find((x) => x.provider === p.id);
          return (
            <div key={p.id} className="rounded-xl border border-border p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm">{p.name}</span>
                  {p.free && <Badge tone="accent">יש מסלול חינמי</Badge>}
                </div>
                {s && (
                  <Badge tone="success">
                    <CheckCircle2 className="h-3 w-3" /> מוגדר ••••{s.last4}
                  </Badge>
                )}
              </div>
              <div className="mt-3 flex gap-2">
                <Input
                  type="password"
                  autoComplete="off"
                  dir="ltr"
                  value={values[p.id] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [p.id]: e.target.value }))}
                  placeholder={s ? "הדבקת מפתח חדש להחלפה" : p.hint}
                  aria-label={`מפתח ${p.name}`}
                  className="h-9"
                />
                <Button size="sm" onClick={() => save(p.id)} disabled={!!busy || !(values[p.id] ?? "").trim()} loading={busy === `save-${p.id}`}>
                  שמירה
                </Button>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs">
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                  <ExternalLink className="h-3 w-3" /> קבלת מפתח
                </a>
                {s && (
                  <span className="flex gap-3">
                    <button type="button" onClick={() => test(p.id)} className="hit inline-flex items-center gap-1 text-fg-muted hover:text-fg" disabled={!!busy}>
                      <Play className="h-3 w-3" /> {busy === `test-${p.id}` ? "בודק…" : "בדיקה"}
                    </button>
                    <button type="button" disabled={!!busy} onClick={() => remove(p.id)} className="hit inline-flex items-center gap-1 text-danger hover:underline">
                      <Trash2 className="h-3 w-3" /> מחיקה
                    </button>
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-fg-muted">
        המפתחות נשמרים מוצפנים בשרת ולעולם לא נשלחים חזרה לדפדפן — רואים רק את 4 התווים האחרונים. הבקשות נשלחות לספק ישירות מהשרת. מומלץ להתחיל עם Gemini: חינמי וכולל חיפוש ברשת למרכז המחקר.
      </p>
    </Card>
  );
}
