import { notFound } from "next/navigation";
import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { ChevronRight } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { subjects, topicMastery, topics } from "@/db/schema";
import { loadTopicsWithMastery, methodEffectiveness } from "@/server/services/plan";
import { PageHeader } from "@/components/ui/misc";
import { TopicManager } from "@/components/subjects/topic-manager";
import { SubjectActions } from "@/components/subjects/subject-actions";
import { retention } from "@/lib/domain/mastery";
import { chooseMethod, SUBJECT_PROFILES, type SubjectKind } from "@/lib/domain/methods";
import { colorOf } from "@/lib/colors";
import { getT } from "@/server/i18n";

export default async function SubjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const user = await requireUser();
  const t = await getT();
  const [s] = await db.select().from(subjects).where(and(eq(subjects.id, id), eq(subjects.userId, user.id)));
  if (!s) notFound();
  const [all, masteryRows, eff] = await Promise.all([
    loadTopicsWithMastery(user.id),
    db.select({ m: topicMastery, d: topics.description }).from(topicMastery).innerJoin(topics, eq(topics.id, topicMastery.topicId)).where(and(eq(topicMastery.userId, user.id), eq(topics.subjectId, id))),
    methodEffectiveness(user.id),
  ]);
  const descs = await db.select({ id: topics.id, description: topics.description }).from(topics).where(and(eq(topics.subjectId, id), eq(topics.userId, user.id)));
  const descMap = new Map(descs.map((d) => [d.id, d.description]));
  const mMap = new Map(masteryRows.map((r) => [r.m.topicId, r.m]));
  const now = new Date();
  const views = all
    .filter((x) => x.subjectId === id)
    .map((x) => {
      const m = mMap.get(x.id);
      const mistakes = Object.entries(m?.mistakes ?? {}).sort((a, b) => b[1] - a[1]);
      const R = retention(x, now);
      return {
        id: x.id,
        name: x.name,
        description: descMap.get(x.id) ?? "",
        difficulty: x.difficulty,
        understanding: x.understanding,
        attempts: x.attempts,
        accuracy: m && m.attempts ? m.correct / m.attempts : null,
        level: x.level,
        retention: R,
        dueCards: x.dueCards,
        failStreak: x.failStreak,
        topMistake: mistakes[0]?.[0] ?? null,
        method: chooseMethod({ kind: x.subjectKind, understanding: x.understanding, level: x.level, retention: R, failStreak: x.failStreak, attempts: x.attempts, examInDays: null, effectiveness: eff }),
      };
    });
  const profile = SUBJECT_PROFILES[s.kind as SubjectKind] ?? SUBJECT_PROFILES.other;

  return (
    <div>
      <Link href="/subjects" className="mb-3 inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg">
        <ChevronRight className="h-4 w-4 ltr:rotate-180" /> כל המקצועות
      </Link>
      <PageHeader
        title={s.name}
        description={`${t.subjectKinds[s.kind as keyof typeof t.subjectKinds] ?? s.kind} · ${views.length} נושאים`}
        icon={<span className="text-lg font-bold" style={{ color: "white" }}>{s.name.slice(0, 1)}</span>}
        actions={<SubjectActions subject={{ id: s.id, name: s.name, kind: s.kind as SubjectKind, color: s.color, difficulty: s.difficulty }} />}
      />
      <div className="card mb-5 p-4 text-sm" style={{ borderInlineStartWidth: 4, borderInlineStartColor: colorOf(s.color) }}>
        <span className="font-medium">איך כדאי ללמוד את המקצוע הזה: </span>
        <span className="text-fg-muted">{profile.why}</span>
      </div>
      <TopicManager subjectId={s.id} topics={views} />
    </div>
  );
}
