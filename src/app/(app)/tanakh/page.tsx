import { and, desc, eq, inArray } from "drizzle-orm";
import { ScrollText } from "lucide-react";
import { db } from "@/db";
import { methodSessions } from "@/db/schema";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui/misc";
import { TANAKH_LESSONS } from "@/lib/lessons/builtin";
import { TanakhClient, type DeckStats } from "@/components/tanakh/tanakh-client";

export const metadata = { title: "תנ״ך" };

/** Tanakh lessons: presentations built from the student's worksheets, with practice and real results. */
export default async function TanakhPage({ searchParams }: { searchParams: Promise<{ l?: string }> }) {
  const user = await requireUser();
  const { l } = await searchParams;
  const results = await db
    .select({ input: methodSessions.input, score: methodSessions.score })
    .from(methodSessions)
    .where(and(eq(methodSessions.userId, user.id), eq(methodSessions.method, "lesson"), inArray(methodSessions.input, TANAKH_LESSONS.map((x) => x.id))))
    .orderBy(desc(methodSessions.createdAt));
  const stats: DeckStats = {};
  for (const r of results) {
    const pct = Math.round(r.score ?? 0);
    const s = (stats[r.input] ??= { last: pct, best: pct, count: 0 }); // newest first
    s.best = Math.max(s.best, pct);
    s.count++;
  }
  const theme = user.prefs.theme === "dark" || user.prefs.theme === "light" ? `?theme=${user.prefs.theme}` : "";
  const currentId = TANAKH_LESSONS.some((x) => x.id === l) ? l! : TANAKH_LESSONS[0].id;
  return (
    <div>
      <PageHeader title="תנ״ך" description="מצגות לפי דפי העבודה: הפסוקים, הפירושים, טעויות נפוצות ותרגול עם משוב מיידי." icon={<ScrollText className="h-5 w-5" />} />
      <TanakhClient lessons={TANAKH_LESSONS} stats={stats} currentId={currentId} theme={theme} />
    </div>
  );
}
