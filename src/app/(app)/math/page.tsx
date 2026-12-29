import { Sigma } from "lucide-react";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui/misc";
import { MATH_LESSONS, withTests } from "@/lib/lessons/builtin";
import { DeckLibrary } from "@/components/lessons/deck-library";
import { loadDeckStats } from "@/server/services/deck-stats";

export const metadata = { title: "מתמטיקה" };

/** Math (grade 8, gifted class): a deck, a practice sheet and a test for every topic. */
export default async function MathPage({ searchParams }: { searchParams: Promise<{ l?: string }> }) {
  const user = await requireUser();
  const { l } = await searchParams;
  const stats = await loadDeckStats(user.id, MATH_LESSONS.flatMap((x) => [x.id, `${x.id}-test`, `${x.id}-practice`]));
  const theme = user.prefs.theme === "dark" || user.prefs.theme === "light" ? `?theme=${user.prefs.theme}` : "";
  const currentId = MATH_LESSONS.some((x) => x.id === l) ? l! : MATH_LESSONS[0].id;
  return (
    <div>
      <PageHeader title="מתמטיקה" description="אלגברה לכיתה ח מופת. לכל נושא מצגת, דף תרגול ומבחן." icon={<Sigma className="h-5 w-5" />} />
      <DeckLibrary lessons={withTests(MATH_LESSONS)} stats={stats} currentId={currentId} theme={theme} basePath="/math" />
    </div>
  );
}
