import { and, desc, eq } from "drizzle-orm";
import { Atom } from "lucide-react";
import { db } from "@/db";
import { materials, methodSessions } from "@/db/schema";
import { requireUser } from "@/server/auth";
import { aiConfigured } from "@/server/ai";
import { PageHeader } from "@/components/ui/misc";
import { PHYSICS_LESSONS, withTests } from "@/lib/lessons/builtin";
import { EnglishClient, type LessonCard, type LessonStats } from "@/components/english/english-client";

export const metadata = { title: "פיזיקה" };

/** Physics (grade 8): built-in decks with a test each, the student's own AI decks, and "make a lesson from my worksheet". */
export default async function PhysicsPage({ searchParams }: { searchParams: Promise<{ l?: string }> }) {
  const user = await requireUser();
  const { l } = await searchParams;
  const [mine, results, aiReady] = await Promise.all([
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
  ]);
  const lessons: LessonCard[] = [
    ...withTests(PHYSICS_LESSONS),
    ...mine.filter((m) => m.data.deck && m.data.deckSubject === "physics").map((m) => ({ id: m.id, title: m.title, desc: `${m.data.deck!.slides.length} שקופיות`, mine: true, level: m.data.deckLevel, hasTest: !!m.data.test, hasPractice: !!m.data.practice })),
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
      <PageHeader title="פיזיקה" description="כיתה ח: מצגות עם דוגמאות פתורות, דף נוסחאות, טעויות נפוצות, תרגול ומבחן לכל נושא. אפשר גם לצרף דף שאלות מהכיתה." icon={<Atom className="h-5 w-5" />} />
      <EnglishClient lessons={lessons} stats={stats} currentId={lessons.some((x) => x.id === l) ? l! : lessons[0].id} theme={theme} aiReady={aiReady} basePath="/physics" subject="physics" />
    </div>
  );
}
