import { Suspense } from "react";
import { PageHeader } from "@/components/ui/misc";
import { requireUser } from "@/server/auth";
import { topicMaterials, topicOptions } from "@/server/services/methods-data";
import { Blurting } from "@/components/methods/blurting";
import { TopicPicker } from "@/components/methods/topic-picker";

export const metadata = { title: "Blurting" };

export default async function BlurtingPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const user = await requireUser();
  const { topic } = await searchParams;
  const topics = await topicOptions(user.id);
  const t = topics.find((x) => x.id === topic) ?? null;
  const mats = t ? await topicMaterials(user.id, t.id) : [];
  return (
    <div className="max-w-4xl">
      <PageHeader title="שיטת ה-Blurting" description="לומדים, סוגרים את החומר, כותבים הכל מהזיכרון — ומגלים מה באמת נקלט." actions={<Suspense><TopicPicker topics={topics} /></Suspense>} />
      <Blurting key={t?.id ?? "none"} topicId={t?.id ?? null} topicName={t?.name ?? null} materials={mats} />
    </div>
  );
}
