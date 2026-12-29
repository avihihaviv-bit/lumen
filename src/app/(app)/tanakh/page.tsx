import { ScrollText } from "lucide-react";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui/misc";
import { TANAKH_LESSONS, withTests } from "@/lib/lessons/builtin";
import { DeckLibrary } from "@/components/lessons/deck-library";
import { loadDeckStats } from "@/server/services/deck-stats";

export const metadata = { title: "תנ״ך" };

/** תנ״ך: built-in lesson decks with practice and real results. */
export default async function TanakhPage({ searchParams }: { searchParams: Promise<{ l?: string }> }) {
  const user = await requireUser();
  const { l } = await searchParams;
  const stats = await loadDeckStats(user.id, TANAKH_LESSONS.flatMap((x) => [x.id, `${x.id}-test`, `${x.id}-practice`]));
  const theme = user.prefs.theme === "dark" || user.prefs.theme === "light" ? `?theme=${user.prefs.theme}` : "";
  const currentId = TANAKH_LESSONS.some((x) => x.id === l) ? l! : TANAKH_LESSONS[0].id;
  return (
    <div>
      <PageHeader title="תנ״ך" description="מצגות לפי דפי העבודה: הפסוקים, הפירושים, טעויות נפוצות ותרגול עם משוב מיידי." icon={<ScrollText className="h-5 w-5" />} />
      <DeckLibrary lessons={withTests(TANAKH_LESSONS)} stats={stats} currentId={currentId} theme={theme} basePath="/tanakh" />
    </div>
  );
}
