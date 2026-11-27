import Link from "next/link";
import { BookOpen } from "lucide-react";
import { requireUser } from "@/server/auth";
import { loadTopicsWithMastery } from "@/server/services/plan";
import { db } from "@/db";
import { subjects } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { EmptyState, PageHeader, Progress, Badge } from "@/components/ui/misc";
import { NewSubjectButton } from "@/components/subjects/subject-form";
import { colorOf } from "@/lib/colors";
import { getT } from "@/server/i18n";

export const metadata = { title: "מקצועות" };

export default async function SubjectsPage() {
  const user = await requireUser();
  const t = await getT();
  const [subs, topics] = await Promise.all([
    db.select().from(subjects).where(eq(subjects.userId, user.id)).orderBy(asc(subjects.createdAt)),
    loadTopicsWithMastery(user.id),
  ]);
  return (
    <div>
      <PageHeader title="מקצועות ונושאים" description="רמת השליטה מחושבת מהתרגולים, הכרטיסיות והמבחנים שלך." icon={<BookOpen className="h-5 w-5" />} actions={<NewSubjectButton />} />
      {subs.length === 0 ? (
        <div className="card">
          <EmptyState icon={<BookOpen className="h-6 w-6" />} title="עוד אין מקצועות" description="הוסיפו את המקצועות שאתם לומדים — הם הבסיס לתוכנית, לכרטיסיות ולתרגולים." action={<NewSubjectButton />} />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {subs.map((s) => {
            const ts = topics.filter((x) => x.subjectId === s.id);
            const practiced = ts.filter((x) => x.attempts > 0);
            const avg = practiced.length ? practiced.reduce((a, x) => a + x.understanding, 0) / practiced.length : 0;
            const due = ts.reduce((a, x) => a + x.dueCards, 0);
            return (
              <Link key={s.id} href={`/subjects/${s.id}`} className="card p-5 transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]">
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-xl text-lg font-bold" style={{ background: `${colorOf(s.color)}22`, color: colorOf(s.color) }}>
                    {s.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-semibold truncate">{s.name}</h2>
                    <p className="text-xs text-fg-muted">
                      {t.subjectKinds[s.kind as keyof typeof t.subjectKinds] ?? s.kind} · {ts.length} נושאים
                    </p>
                  </div>
                </div>
                <div className="mt-5">
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-fg-muted">שליטה ממוצעת</span>
                    <span className="font-medium tabular-nums">{practiced.length ? `${Math.round(avg)}%` : "טרם נמדד"}</span>
                  </div>
                  <Progress value={avg} label={`שליטה ב${s.name}`} />
                </div>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  <Badge>{practiced.length}/{ts.length} תורגלו</Badge>
                  {due > 0 && <Badge tone="accent">{due} כרטיסיות לחזרה</Badge>}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
