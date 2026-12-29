import { SpellCheck } from "lucide-react";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui/misc";
import { HEBREW_LESSONS, withTests } from "@/lib/lessons/builtin";
import { DeckLibrary } from "@/components/lessons/deck-library";
import { loadDeckStats } from "@/server/services/deck-stats";

export const metadata = { title: "לשון" };

/** לשון: built-in lesson decks with practice and real results. */
export default async function LashonPage({ searchParams }: { searchParams: Promise<{ l?: string }> }) {
  const user = await requireUser();
  const { l } = await searchParams;
  const stats = await loadDeckStats(user.id, HEBREW_LESSONS.flatMap((x) => [x.id, `${x.id}-test`, `${x.id}-practice`]));
  const theme = user.prefs.theme === "dark" || user.prefs.theme === "light" ? `?theme=${user.prefs.theme}` : "";
  const currentId = HEBREW_LESSONS.some((x) => x.id === l) ? l! : HEBREW_LESSONS[0].id;
  return (
    <div>
      <PageHeader title="לשון" description="מצגות בלשון: הסבר, טבלאות, טעויות נפוצות ותרגול עם משוב מיידי." icon={<SpellCheck className="h-5 w-5" />} />
      <DeckLibrary lessons={withTests(HEBREW_LESSONS)} stats={stats} currentId={currentId} theme={theme} basePath="/lashon" />
    </div>
  );
}
