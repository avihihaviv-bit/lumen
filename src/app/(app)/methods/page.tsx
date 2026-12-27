import Link from "next/link";
import { count, eq, avg } from "drizzle-orm";
import { FlaskConical, ChevronLeft } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { methodSessions } from "@/db/schema";
import { methodEffectiveness } from "@/server/services/plan";
import { Badge, PageHeader } from "@/components/ui/misc";
import { METHOD_INFO } from "@/lib/methods-info";
import { SUBJECT_PROFILES } from "@/lib/domain/methods";
import { he } from "@/i18n/he";

export const metadata = { title: "שיטות למידה" };

export default async function MethodsPage() {
  const user = await requireUser();
  const [stats, eff] = await Promise.all([
    db.select({ method: methodSessions.method, n: count(), avg: avg(methodSessions.score) }).from(methodSessions).where(eq(methodSessions.userId, user.id)).groupBy(methodSessions.method),
    methodEffectiveness(user.id),
  ]);
  const st = new Map(stats.map((s) => [s.method, s]));
  return (
    <div>
      <PageHeader title="מנוע שיטות הלמידה" description="לכל מקצוע ונושא — השיטה שמתאימה לו, ומעקב אחרי מה שעובד בשבילך." icon={<FlaskConical className="h-5 w-5" />} />
      <Link href="/study" className="card mb-4 flex items-center gap-3 border-primary/40 bg-primary-soft p-4 transition-transform hover:-translate-y-0.5">
        <span className="text-2xl" aria-hidden>🎓</span>
        <div className="flex-1">
          <p className="font-semibold">חדש: לימוד חכם לפי מקצוע</p>
          <p className="text-sm text-fg-muted">אנגלית, מתמטיקה, פיזיקה, מדעים, ערבית ולשון — 3 שיטות לכל מקצוע עם תרגול אינטראקטיבי, חזרה מרווחת ומעקב התקדמות.</p>
        </div>
        <ChevronLeft className="h-5 w-5 text-primary ltr:rotate-180" />
      </Link>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {METHOD_INFO.map((m) => {
          const s = st.get(m.key);
          const e = eff?.[m.key as keyof typeof eff];
          return (
            <Link key={m.key} href={m.href} className="card p-5 flex flex-col transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold">{m.title}</h2>
                <ChevronLeft className="h-4 w-4 text-fg-subtle ltr:rotate-180" />
              </div>
              <p className="mt-2 text-sm">{m.what}</p>
              <p className="mt-2 text-xs text-fg-muted">{m.why}</p>
              <p className="mt-2 text-xs text-fg-muted">
                <b>מתאים במיוחד: </b>
                {m.best}
              </p>
              <div className="mt-auto pt-4 flex flex-wrap gap-1.5">
                {s ? <Badge tone="primary">{s.n} מפגשים{s.avg ? ` · ציון ממוצע ${Math.round(Number(s.avg))}` : ""}</Badge> : <Badge>עוד לא נוסה</Badge>}
                {e && e.n >= 1 && <Badge tone="success">דיוק אחרי השיטה: {Math.round(e.avg * 100)}% ({e.n})</Badge>}
              </div>
            </Link>
          );
        })}
      </div>
      <div className="card mt-6 p-5">
        <h2 className="font-semibold mb-3">איך המאמן בוחר שיטה לכל מקצוע</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(SUBJECT_PROFILES).map(([k, p]) => (
            <div key={k} className="rounded-xl bg-subtle/60 p-3">
              <div className="text-sm font-semibold">{he.subjectKinds[k as keyof typeof he.subjectKinds]}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {p.methods.map((x) => (
                  <Badge key={x} tone="accent">
                    {he.methods[x as keyof typeof he.methods] ?? x}
                  </Badge>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-fg-muted">{p.why}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-fg-muted">
          מעבר לפרופיל המקצוע, המאמן מתחשב ברמת ההבנה, בסיכון השכחה, במבחנים קרובים ובטעויות חוזרות — ואחרי מספיק נתונים מעדיף את השיטות שהביאו אצלך את התוצאות הטובות ביותר.
        </p>
      </div>
    </div>
  );
}
