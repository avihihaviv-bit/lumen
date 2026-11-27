import { Suspense } from "react";
import { PageHeader } from "@/components/ui/misc";
import { requireUser } from "@/server/auth";
import { topicOptions } from "@/server/services/methods-data";
import { CornellForm } from "@/components/methods/cornell-form";
import { TopicPicker } from "@/components/methods/topic-picker";

export const metadata = { title: "סיכום קורנל" };

export default async function CornellPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const user = await requireUser();
  const { topic } = await searchParams;
  const topics = await topicOptions(user.id);
  const t = topics.find((x) => x.id === topic) ?? null;
  return (
    <div className="max-w-5xl">
      <PageHeader title="סיכום בשיטת קורנל" description="הערות + שאלות מפתח + סיכום. השאלות הופכות את הסיכום לכלי חזרה." actions={<Suspense><TopicPicker topics={topics} /></Suspense>} />
      <CornellForm key={t?.id ?? "x"} topicId={t?.id ?? null} subjectId={t?.subjectId ?? null} topicName={t?.name ?? null} />
    </div>
  );
}
