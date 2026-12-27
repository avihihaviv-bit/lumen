import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { mapsFor, reviewsFor, smartAnalysis } from "@/server/services/smart";
import { isSmartSubject, methodOf, subjectInfo } from "@/lib/smart/methods";
import { PageHeader } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { Trainer } from "@/components/smart/trainer";
import { Rich } from "@/components/smart/shared";

export async function generateMetadata({ params }: { params: Promise<{ subject: string; method: string }> }) {
  const { subject, method } = await params;
  return { title: methodOf(subject, method)?.he ?? "תרגול" };
}

export default async function MethodPractice({ params, searchParams }: { params: Promise<{ subject: string; method: string }>; searchParams: Promise<{ topic?: string; review?: string }> }) {
  const [{ subject, method }, sp] = await Promise.all([params, searchParams]);
  if (!isSmartSubject(subject)) notFound();
  const m = methodOf(subject, method);
  if (!m) notFound();
  const user = await requireUser();
  const [reviews, a, maps] = await Promise.all([reviewsFor(user.id, subject), smartAnalysis(user.id, user.prefs.timezone), m.trainer === "concept-map" ? mapsFor(user.id, subject) : Promise.resolve([])]);
  const now = Date.now();
  const due = reviews.filter((r) => +r.dueAt <= now && (r.method === method || m.trainer.startsWith("math") || m.trainer === "language-sr")).sort((x, y) => y.lapses - x.lapses);
  const data = {
    reviews: reviews.map((r) => ({ itemKey: r.itemKey, dueAt: r.dueAt.toISOString(), lapses: r.lapses, label: r.label })),
    due: (subject === "math" ? due.map((r) => r.topic) : due.map((r) => r.itemKey)),
    weak: a.weak.filter((w) => w.subject === subject).map((w) => w.topic),
    topic: sp.topic ?? null,
    maps: maps.map((x) => ({ id: x.id, title: x.title, nodes: x.nodes, edges: x.edges })),
  };
  return (
    <div className="space-y-4">
      <PageHeader
        title={`${m.emoji} ${m.he}`}
        description={`${subjectInfo(subject)!.he} · ${m.en}`}
        actions={<LinkButton href={`/study/${subject}`} variant="ghost">כל השיטות</LinkButton>}
      />
      <details className="card p-4 text-sm">
        <summary className="cursor-pointer font-medium">איך עובדים בשיטה? ({m.steps.length} שלבים)</summary>
        <ol className="mt-2 list-decimal space-y-1 ps-5">{m.steps.map((x, i) => <li key={i}><Rich text={x} /></li>)}</ol>
      </details>
      {sp.review && due.length > 0 && <p className="rounded-xl bg-warning-soft px-4 py-2 text-sm">⏰ מצב חזרה: {due.length} פריטים שהגיע זמנם יופיעו ראשונים.</p>}
      <Trainer subject={subject} method={m} data={data} />
    </div>
  );
}
