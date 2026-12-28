import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { dueSummary, smartAnalysis } from "@/server/services/smart";
import { recommendMethod } from "@/lib/smart/analysis";
import { SMART_METHODS, isSmartSubject, subjectGradient, subjectInfo } from "@/lib/smart/methods";
import { MethodCard } from "@/components/smart/method-card";
import { StudyHero } from "@/components/smart/hero";
import { MASTER_N, statusOf } from "@/lib/smart/status";

export async function generateMetadata({ params }: { params: Promise<{ subject: string }> }) {
  const { subject } = await params;
  return { title: `שיטות למידה · ${subjectInfo(subject)?.he ?? ""}` };
}

export default async function SubjectMethods({ params }: { params: Promise<{ subject: string }> }) {
  const { subject } = await params;
  if (!isSmartSubject(subject)) notFound();
  const user = await requireUser();
  const [a, due] = await Promise.all([smartAnalysis(user.id, user.prefs.timezone), dueSummary(user.id)]);
  const info = subjectInfo(subject)!;
  const g = subjectGradient(subject);
  const st = a.subjects.find((s) => s.subject === subject)!;
  const rec = st.n ? recommendMethod(subject, a) : null;
  const dn = due.filter((d) => d.subject === subject).reduce((x, d) => x + d.n, 0);
  const verdict = st.verdict === "understands" ? "✅ נראה שיש הבנה אמיתית, לא רק זיכרון." : st.verdict === "memorizing" ? `⚠️ בשליפה מהזיכרון ${st.memoryAcc}%, אבל במשימות הבנה ${st.understandingAcc}%. כדאי לתרגל שיטת הבנה.` : null;
  return (
    <div className="space-y-5">
      <StudyHero
        gradient={g}
        emoji={info.emoji}
        title={info.he}
        subtitle="שלוש השיטות שהכי עובדות במקצוע הזה, כל אחת עם הסבר, שלבים, דוגמה ותרגול."
        back={{ href: "/study", label: "כל המקצועות" }}
        chips={[
          { label: "שיטות הושלמו", value: `${st.methods.filter((m) => statusOf(m) === "done").length}/3` },
          { label: "תשובות", value: st.n },
          ...(st.n ? [{ label: "הצלחה", value: `${st.acc}%` }] : []),
          ...(dn ? [{ label: "לחזרה", value: `⏰ ${dn}` }] : []),
        ]}
      >
        {verdict && <p className="inline-block rounded-xl bg-white/15 px-3 py-1.5 text-sm backdrop-blur">{verdict}</p>}
      </StudyHero>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {SMART_METHODS[subject].map((m, i) => {
          const s = st.methods.find((x) => x.key === m.key)!;
          return <MethodCard key={m.key} index={i} subject={subject} m={m} gradient={g} s={{ n: s.n, acc: s.acc, due: due.find((d) => d.subject === subject && d.method === m.key)?.n ?? 0 }} recommended={rec?.method === m.key ? rec.reason : undefined} />;
        })}
      </div>
      <p className="text-center text-xs text-fg-muted">שיטה מסומנת &quot;הושלמה&quot; אחרי {MASTER_N} תשובות לפחות עם 70% הצלחה ומעלה. הכל נשמר אוטומטית.</p>
    </div>
  );
}
