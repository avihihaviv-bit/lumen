import { notFound } from "next/navigation";
import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { ChevronRight, Lightbulb, Sigma, ListOrdered, ThumbsUp, ThumbsDown, AlertTriangle, ExternalLink } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { trickProgress } from "@/db/schema";
import { Badge } from "@/components/ui/misc";
import { Card, CardHeader } from "@/components/ui/card";
import { TRICKS, TRICK_TOPICS } from "@/content/tricks";
import { LearnedToggle } from "@/components/academies/learned-toggle";
import { TrickQuizButton } from "@/components/academies/start-buttons";
import { he } from "@/i18n/he";
import { trickScores } from "@/server/services/tricks";

export default async function TrickPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = TRICKS.find((x) => x.id === id);
  if (!t) notFound();
  const user = await requireUser();
  const [[p], best] = await Promise.all([db.select().from(trickProgress).where(and(eq(trickProgress.userId, user.id), eq(trickProgress.trickId, id))), trickScores(user.id)]);
  return (
    <div className="max-w-4xl space-y-5">
      <Link href="/tricks" className="inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg">
        <ChevronRight className="h-4 w-4 ltr:rotate-180" /> כל הטריקים
      </Link>
      <div className="card p-6">
        <div className="flex flex-wrap gap-2 mb-2">
          <Badge tone="primary">{TRICK_TOPICS[t.topic]}</Badge>
          <Badge>{he.difficulty[t.difficulty]}</Badge>
          {best.has(t.id) && <Badge tone="accent">ציון שיא {best.get(t.id)}</Badge>}
        </div>
        <h1 className="text-2xl font-bold">{t.name}</h1>
        <p className="mt-2 text-fg-muted">{t.summary}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <LearnedToggle trickId={t.id} learned={!!p?.learnedAt} />
          <TrickQuizButton trickId={t.id} level="all" label="בוחן קצר (6 שאלות)" />
        </div>
        <p className="mt-4 text-xs text-fg-subtle">
          {t.sourceUrl ? (
            <a href={t.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary">
              <ExternalLink className="h-3.5 w-3.5" /> סרטון מקור (אומת {t.sourceVerifiedAt})
            </a>
          ) : (
            "מקור: הסבר מקורי של Lumen — לא אומת סרטון מקור לטריק זה."
          )}
        </p>
      </div>

      <Card>
        <CardHeader title="איך זה עובד" icon={<Lightbulb className="h-4 w-4" />} />
        <p className="leading-relaxed">{t.explanation}</p>
      </Card>
      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader title="למה זה עובד" icon={<Sigma className="h-4 w-4" />} />
          <p className="leading-relaxed" dir="auto">{t.why}</p>
          <p className="mt-3 text-sm text-fg-muted"><b>העיקרון המתמטי: </b>{t.principle}</p>
        </Card>
        <Card>
          <CardHeader title="דוגמאות שלב-אחר-שלב" icon={<ListOrdered className="h-4 w-4" />} />
          <div className="space-y-3">
            {t.steps.map((s) => (
              <div key={s.example} className="rounded-xl bg-subtle/60 p-3">
                <div className="font-semibold" dir="ltr" style={{ textAlign: "start" }}>{s.example}</div>
                <ol className="mt-1 list-decimal ps-5 text-sm space-y-0.5">
                  {s.work.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        <Card>
          <CardHeader title="מתי כדאי" icon={<ThumbsUp className="h-4 w-4" />} />
          <p className="text-sm">{t.useWhen}</p>
        </Card>
        <Card>
          <CardHeader title="מתי לא" icon={<ThumbsDown className="h-4 w-4" />} />
          <p className="text-sm">{t.avoidWhen}</p>
        </Card>
        <Card>
          <CardHeader title="טעויות נפוצות" icon={<AlertTriangle className="h-4 w-4" />} />
          <ul className="list-disc ps-5 text-sm space-y-1">
            {t.mistakes.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </Card>
      </div>
      <Card>
        <CardHeader title="תרגול לפי רמה" />
        <div className="grid gap-3 sm:grid-cols-3">
          {(["easy", "medium", "hard"] as const).map((l) => (
            <div key={l} className="rounded-xl border border-border p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-sm">{he.difficulty[l]}</span>
                <TrickQuizButton trickId={t.id} level={l} label="תרגול" />
              </div>
              <ul className="text-sm text-fg-muted space-y-1" dir="auto">
                {t.practice[l].map((q) => (
                  <li key={q.prompt}>{q.prompt}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
