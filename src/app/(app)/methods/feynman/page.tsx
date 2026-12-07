import { Suspense } from "react";
import { PageHeader } from "@/components/ui/misc";
import { requireUser } from "@/server/auth";
import { topicOptions } from "@/server/services/methods-data";
import { FeynmanAI, FeynmanSelf } from "@/components/methods/feynman";
import { TopicPicker } from "@/components/methods/topic-picker";
import { aiConfigured } from "@/server/ai";

export const metadata = { title: "טכניקת פיינמן" };

export default async function FeynmanPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const user = await requireUser();
  const { topic } = await searchParams;
  const topics = await topicOptions(user.id);
  const t = topics.find((x) => x.id === topic) ?? null;
  return (
    <div className="max-w-3xl">
      <PageHeader title="טכניקת פיינמן" description="הסבירו בפשטות — וגלו איפה ההבנה עוד לא שלמה." actions={<Suspense><TopicPicker topics={topics} /></Suspense>} />
      {(await aiConfigured()) ? <FeynmanAI key={t?.id ?? "x"} topicId={t?.id ?? null} topicName={t?.name ?? null} /> : <FeynmanSelf key={t?.id ?? "x"} topicId={t?.id ?? null} topicName={t?.name ?? null} />}
    </div>
  );
}
