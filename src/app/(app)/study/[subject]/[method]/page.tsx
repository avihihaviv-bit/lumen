import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { mapsFor, reviewsFor, smartAnalysis } from "@/server/services/smart";
import { isSmartSubject, methodOf, subjectGradient, subjectInfo } from "@/lib/smart/methods";
import { StudyHero } from "@/components/smart/hero";
import { Steps } from "@/components/smart/method-card";
import { Trainer } from "@/components/smart/trainer";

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
      <StudyHero compact gradient={subjectGradient(subject)} emoji={m.emoji} title={m.he} subtitle={`${subjectInfo(subject)!.he} · ${m.en}`} back={{ href: `/study/${subject}`, label: `השיטות ב${subjectInfo(subject)!.he}` }} />
      <details className="card group p-4 text-sm">
        <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary-soft text-primary" aria-hidden>?</span>
          איך עובדים בשיטה? ({m.steps.length} שלבים)
          <span className="ms-auto text-fg-subtle transition-transform group-open:rotate-180" aria-hidden>▾</span>
        </summary>
        <div className="mt-3"><Steps steps={m.steps} gradient={subjectGradient(subject)} /></div>
      </details>
      {sp.review && due.length > 0 && <p className="animate-in rounded-2xl border border-warning/30 bg-warning-soft px-4 py-2.5 text-sm font-medium">⏰ מצב חזרה: {due.length === 1 ? "פריט אחד שהגיע זמנו יופיע ראשון." : `${due.length} פריטים שהגיע זמנם יופיעו ראשונים.`}</p>}
      <Trainer subject={subject} method={m} data={data} />
    </div>
  );
}
