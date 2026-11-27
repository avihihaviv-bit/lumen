import Link from "next/link";
import { eq } from "drizzle-orm";
import { Wand2, Info, CheckCircle2 } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { trickProgress } from "@/db/schema";
import { trickScores } from "@/server/services/tricks";
import { Alert, Badge, PageHeader } from "@/components/ui/misc";
import { TRICKS, TRICK_TOPICS } from "@/content/tricks";
import { he } from "@/i18n/he";

export const metadata = { title: "אקדמיית טריקים" };

export default async function TricksPage() {
  const user = await requireUser();
  const [progress, best] = await Promise.all([db.select().from(trickProgress).where(eq(trickProgress.userId, user.id)), trickScores(user.id)]);
  const learned = new Set(progress.filter((p) => p.learnedAt).map((p) => p.trickId));
  const topics = Object.keys(TRICK_TOPICS) as (keyof typeof TRICK_TOPICS)[];
  return (
    <div className="space-y-6">
      <PageHeader title="אקדמיית הטריקים המתמטיים" description={`${learned.size}/${TRICKS.length} טריקים נלמדו · כל טריק עם הוכחה למה הוא עובד ותרגול בשלוש רמות.`} icon={<Wand2 className="h-5 w-5" />} />
      <Alert tone="warning" title="שקיפות לגבי מקורות">
        האקדמיה מכסה טריקים מוכרים של חשבון בעל-פה, מהסוג שמופיע בסדרות סרטונים קצרים כמו &quot;Math Hack Monday&quot;. לא הצלחנו לאמת פרקים ספציפיים בסדרה, ולכן ההסברים, ההוכחות והתרגילים נכתבו כאן במקור — ואף טריק לא מוצג כאילו נלקח מהסדרה. כשמקור מאומת יתווסף, הוא יופיע בדף הטריק.
      </Alert>
      {topics.map((tp) => {
        const list = TRICKS.filter((t) => t.topic === tp);
        if (!list.length) return null;
        return (
          <section key={tp}>
            <h2 className="mb-3 font-semibold">{TRICK_TOPICS[tp]}</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((t) => (
                <Link key={t.id} href={`/tricks/${t.id}`} className="card p-5 transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold">{t.name}</h3>
                    {learned.has(t.id) && <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-label="נלמד" />}
                  </div>
                  <p className="mt-2 text-sm text-fg-muted">{t.summary}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Badge tone={t.difficulty === "easy" ? "success" : t.difficulty === "medium" ? "primary" : "warning"}>{he.difficulty[t.difficulty]}</Badge>
                    {best.has(t.id) && <Badge tone="accent">ציון שיא {best.get(t.id)}</Badge>}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
      <p className="flex items-center gap-1.5 text-xs text-fg-subtle">
        <Info className="h-3.5 w-3.5" /> טריקים נלמדים נכנסים לארגז הכלים שלך ומעניקים XP.
      </p>
    </div>
  );
}
