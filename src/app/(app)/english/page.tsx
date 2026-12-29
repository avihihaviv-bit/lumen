import { and, desc, eq } from "drizzle-orm";
import { Languages } from "lucide-react";
import { db } from "@/db";
import { materials, methodSessions } from "@/db/schema";
import { requireUser } from "@/server/auth";
import { aiConfigured } from "@/server/ai";
import { PageHeader } from "@/components/ui/misc";
import { ENGLISH_LESSONS, withTests } from "@/lib/lessons/builtin";
import { EnglishClient, type LessonCard, type LessonStats } from "@/components/english/english-client";
import { loadEnglishLevel } from "@/server/services/english-level";

export const metadata = { title: "אנגלית" };

/** English lessons: each one is a presentation with tips, common mistakes and practice. Results show the student's level. */
export default async function EnglishPage({ searchParams }: { searchParams: Promise<{ l?: string }> }) {
  const user = await requireUser();
  const { l } = await searchParams;
  const [mine, results, aiReady, level] = await Promise.all([
    db
      .select({ id: materials.id, title: materials.title, data: materials.data })
      .from(materials)
      .where(and(eq(materials.userId, user.id), eq(materials.type, "lesson"), eq(materials.origin, "ai")))
      .orderBy(desc(materials.createdAt)),
    db
      .select({ input: methodSessions.input, score: methodSessions.score })
      .from(methodSessions)
      .where(and(eq(methodSessions.userId, user.id), eq(methodSessions.method, "lesson")))
      .orderBy(desc(methodSessions.createdAt)),
    aiConfigured(),
    loadEnglishLevel(user.id),
  ]);

  const lessons: LessonCard[] = [
    ...withTests(ENGLISH_LESSONS),
    ...mine.filter((m) => m.data.deck && m.data.deckSubject !== "physics").map((m) => ({ id: m.id, title: m.title, desc: `${m.data.deck!.slides.length} שקופיות`, mine: true, level: m.data.deckLevel, hasTest: !!m.data.test, hasPractice: !!m.data.practice })),
  ];
  const stats: LessonStats = {};
  for (const r of results) {
    const pct = Math.round(r.score ?? 0);
    const s = (stats[r.input] ??= { last: pct, best: pct, count: 0 }); // newest first → first row is the latest
    s.best = Math.max(s.best, pct);
    s.count++;
  }
  const theme = user.prefs.theme === "dark" || user.prefs.theme === "light" ? `?theme=${user.prefs.theme}` : "";
  return (
    <div>
      <PageHeader title="אנגלית" description="בכל שיעור: מצגת, דף טיפים וטעויות נפוצות, ותרגילים עם משוב מיידי. אפשר גם לבקש שיעור חדש." icon={<Languages className="h-5 w-5" />} />
      <EnglishClient lessons={lessons} stats={stats} currentId={lessons.some((x) => x.id === l) ? l! : lessons[0].id} theme={theme} aiReady={aiReady} level={level} />
    </div>
  );
}
