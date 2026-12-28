import { Activity, CheckCircle2, Cpu, KeyRound, ListTree, Server, XCircle } from "lucide-react";
import { requireAdmin } from "@/server/admin";
import { getRouterOverview } from "@/server/services/ai-admin";
import { Card, CardHeader, StatTile } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/misc";
import { ProviderControls, ResetKey } from "@/components/admin/provider-controls";
import { cn } from "@/lib/cn";

export const metadata = { title: "ניהול ספקי AI" };
export const dynamic = "force-dynamic";

const KIND_HE: Record<string, string> = {
  auth: "אימות",
  rate_limit: "429 קצב",
  quota: "מכסה",
  transient: "זמני/5xx",
  model_unavailable: "מודל לא זמין",
  bad_request: "בקשה שגויה",
  too_large: "גדול מדי",
  invalid_response: "פלט לא תקין",
  refused: "סירוב",
};

export default async function AIAdminPage() {
  await requireAdmin();
  const o = await getRouterOverview();
  const successRate = o.totals.requests ? Math.round((o.totals.ok / o.totals.requests) * 100) : null;
  const available = o.providers.filter((p) => p.available);

  return (
    <div className="space-y-6">
      <PageHeader title="ניהול ספקי AI" description="סדר עדיפויות, מצב המפתחות, מכסות ולוג בקשות. מפתחות לעולם לא מוצגים — רק טביעת אצבע." icon={<Server className="h-5 w-5" />} actions={<ResetKey />} />

      {!o.providers.some((p) => p.configured) && (
        <Alert tone="warning" title="לא הוגדר אף מפתח">
          הגדירו משתני סביבה בשרת, למשל GEMINI_API_KEYS, GROQ_API_KEYS, OPENROUTER_API_KEYS או ANTHROPIC_API_KEY ופרסו מחדש, או שכל משתמש יוסיף מפתח משלו בהגדרות.
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="ספק פעיל (הצלחה אחרונה)" value={o.activeProvider ?? "—"} hint={o.activeModel ? `${o.activeModel}${o.activeAt ? ` · ${o.activeAt.toLocaleTimeString("he-IL", { timeZone: "Asia/Jerusalem" })}` : ""}` : "אין עדיין בקשות"} icon={<Activity className="h-5 w-5" />} />
        <StatTile label="בקשות (24 שעות)" value={o.totals.requests} hint={successRate === null ? undefined : `${successRate}% הצלחה`} icon={<ListTree className="h-5 w-5" />} tone="accent" />
        <StatTile label="ספקים זמינים" value={`${available.length}/${o.providers.length}`} hint={available.map((p) => p.id).join(", ") || "אין"} icon={<CheckCircle2 className="h-5 w-5" />} tone={available.length ? "success" : "danger"} />
        <StatTile label="מפתחות מוגדרים" value={o.providers.reduce((a, p) => a + p.keys.length, 0)} icon={<KeyRound className="h-5 w-5" />} tone="warning" />
      </div>

      <section className="space-y-4">
        <h2 className="font-semibold">סדר עדיפויות (ראשון = ראשי, השאר גיבוי)</h2>
        {o.providers.map((p, i) => (
          <Card key={p.id} className={cn(!p.enabled && "opacity-70")}>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary">{p.position}</span>
                  <h3 className="font-semibold">{p.label}</h3>
                  {!p.configured ? <Badge>לא מוגדר</Badge> : !p.enabled ? <Badge tone="warning">מושבת</Badge> : p.available ? <Badge tone="success">זמין</Badge> : <Badge tone="danger">אין מפתח תקין כרגע</Badge>}
                  {o.activeProvider === p.id && <Badge tone="primary">פעיל</Badge>}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  {Object.entries(p.capabilities)
                    .filter(([, v]) => v)
                    .map(([k]) => (
                      <Badge key={k} tone="accent">
                        {{ stream: "Streaming", structured: "JSON", images: "תמונות", pdf: "PDF", webSearch: "חיפוש ברשת" }[k] ?? k}
                      </Badge>
                    ))}
                </div>
                <p className="mt-2 text-xs text-fg-muted" dir="ltr" style={{ textAlign: "start" }}>
                  small: {p.models.small.join(" → ")} · medium: {p.models.medium.join(" → ")} · large: {p.models.large.join(" → ")}
                </p>
              </div>
              <ProviderControls id={p.id} enabled={p.enabled} first={i === 0} last={i === o.providers.length - 1} configured={p.configured} />
            </div>

            {p.stats && (
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4 lg:grid-cols-8">
                {[
                  ["בקשות", p.stats.total],
                  ["הצלחות", p.stats.ok],
                  ["ממוצע", `${p.stats.avgMs}ms`],
                  ["p95", `${p.stats.p95Ms}ms`],
                  ["429", p.stats.rateLimited],
                  ["מכסה", p.stats.quota],
                  ["אימות", p.stats.auth],
                  ["טוקנים", `${p.stats.tokensIn}/${p.stats.tokensOut}`],
                ].map(([l, v]) => (
                  <div key={l as string} className="rounded-lg bg-subtle px-2.5 py-2">
                    <div className="text-fg-muted">{l}</div>
                    <div className="font-semibold tabular-nums">{v}</div>
                  </div>
                ))}
              </div>
            )}

            {p.keys.length > 0 && (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-fg-muted">
                      <th className="px-2 py-1.5 text-start font-medium">מפתח</th>
                      <th className="px-2 py-1.5 text-start font-medium">מצב</th>
                      <th className="px-2 py-1.5 text-start font-medium">24 שעות</th>
                      <th className="px-2 py-1.5 text-start font-medium">שגיאה אחרונה</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {p.keys.map((k) => (
                      <tr key={k.id} className="border-t border-border">
                        <td className="px-2 py-1.5 font-mono" dir="ltr">
                          {k.id}
                        </td>
                        <td className="px-2 py-1.5">
                          {k.status === "healthy" ? (
                            <Badge tone="success">תקין</Badge>
                          ) : k.status === "cooling" ? (
                            <Badge tone="warning">בקירור {k.cooldownSec} שנ׳ · {k.reason}</Badge>
                          ) : (
                            <Badge tone="danger">שגיאת אימות — בדקו את המפתח</Badge>
                          )}
                        </td>
                        <td className="px-2 py-1.5 tabular-nums">
                          {k.ok24h}/{k.last24h}
                          {k.limit ? ` (מגבלה ${k.limit})` : ""}
                        </td>
                        <td className="px-2 py-1.5 max-w-xs truncate text-fg-muted" title={k.lastError}>
                          {k.lastError ?? "—"}
                        </td>
                        <td className="px-2 py-1.5">{k.status !== "healthy" && <ResetKey keyId={k.id} />}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        ))}
      </section>

      <Card>
        <CardHeader title="לוג בקשות אחרונות" subtitle="ללא תוכן וללא פרטי משתמש — רק נתוני ניתוב" icon={<Cpu className="h-4 w-4" />} />
        {o.recent.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-fg-muted">
                  {["זמן", "פעולה", "ספק", "מפתח", "מודל", "רמה", "תוצאה", "זמן תגובה", "ניסיון"].map((h) => (
                    <th key={h} className="px-2 py-1.5 text-start font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {o.recent.map((e) => (
                  <tr key={e.id} className="border-t border-border">
                    <td className="px-2 py-1.5 tabular-nums whitespace-nowrap">{new Date(e.createdAt).toLocaleTimeString("he-IL", { timeZone: "Asia/Jerusalem" })}</td>
                    <td className="px-2 py-1.5">{e.op}</td>
                    <td className="px-2 py-1.5">{e.provider}</td>
                    <td className="px-2 py-1.5 font-mono" dir="ltr">
                      {e.keyId}
                    </td>
                    <td className="px-2 py-1.5" dir="ltr">
                      {e.model}
                    </td>
                    <td className="px-2 py-1.5">{e.tier}</td>
                    <td className="px-2 py-1.5">
                      {e.ok ? (
                        <span className="inline-flex items-center gap-1 text-success">
                          <CheckCircle2 className="h-3.5 w-3.5" /> הצלחה
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-danger" title={e.message ?? ""}>
                          <XCircle className="h-3.5 w-3.5" /> {KIND_HE[e.kind ?? ""] ?? e.kind} {e.status ?? ""}
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 tabular-nums">{e.latencyMs}ms</td>
                    <td className="px-2 py-1.5 tabular-nums">{e.attempt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-fg-muted">עוד אין בקשות.</p>
        )}
        <p className="mt-3 text-xs text-fg-muted">
          מצב המפתחות (קירור, שגיאות אימות) נשמר בזיכרון של כל מופע שרת. הספירות והלוג נשמרים בבסיס הנתונים ומשותפים לכל המופעים.
        </p>
      </Card>
    </div>
  );
}
