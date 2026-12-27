import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { dueSummary, smartAnalysis } from "@/server/services/smart";
import { recommendMethod } from "@/lib/smart/analysis";
import { SMART_METHODS, isSmartSubject, subjectInfo } from "@/lib/smart/methods";
import { PageHeader } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { MethodCard } from "@/components/smart/method-card";
import { MASTER_N } from "@/lib/smart/status";

export async function generateMetadata({ params }: { params: Promise<{ subject: string }> }) {
  const { subject } = await params;
  return { title: `שיטות למידה — ${subjectInfo(subject)?.he ?? ""}` };
}

export default async function SubjectMethods({ params }: { params: Promise<{ subject: string }> }) {
  const { subject } = await params;
  if (!isSmartSubject(subject)) notFound();
  const user = await requireUser();
  const [a, due] = await Promise.all([smartAnalysis(user.id, user.prefs.timezone), dueSummary(user.id)]);
  const info = subjectInfo(subject)!;
  const st = a.subjects.find((s) => s.subject === subject)!;
  const rec = st.n ? recommendMethod(subject, a) : null;
  const verdict = st.verdict === "understands" ? "✅ נראה שיש הבנה אמיתית — לא רק זיכרון." : st.verdict === "memorizing" ? `⚠️ בשליפה מהזיכרון ${st.memoryAcc}%, אבל במשימות הבנה ${st.understandingAcc}% — כדאי לתרגל שיטת הבנה.` : null;
  return (
    <div className="space-y-5">
      <PageHeader title={`${info.emoji} ${info.he} — שיטות למידה`} description="שלוש השיטות שהכי עובדות במקצוע הזה. כל שיטה כוללת הסבר, שלבים, דוגמה ותרגול אינטראקטיבי." actions={<LinkButton href="/study" variant="ghost">כל המקצועות</LinkButton>} />
      {(st.n > 0 || verdict) && (
        <div className="card flex flex-wrap gap-x-6 gap-y-1 p-4 text-sm">
          <span>תשובות במקצוע: <b>{st.n}</b></span>
          <span>הצלחה: <b>{st.acc ?? 0}%</b></span>
          {verdict && <span>{verdict}</span>}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {SMART_METHODS[subject].map((m) => {
          const s = st.methods.find((x) => x.key === m.key)!;
          return <MethodCard key={m.key} subject={subject} m={m} s={{ n: s.n, acc: s.acc, due: due.find((d) => d.subject === subject && d.method === m.key)?.n ?? 0 }} recommended={rec?.method === m.key ? rec.reason : undefined} />;
        })}
      </div>
      <p className="text-xs text-fg-muted">שיטה מסומנת &quot;הושלמה&quot; אחרי {MASTER_N} תשובות לפחות עם 70% הצלחה ומעלה. הכל נשמר אוטומטית.</p>
    </div>
  );
}
