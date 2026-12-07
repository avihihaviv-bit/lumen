import { Suspense } from "react";
import { asc, eq } from "drizzle-orm";
import { ClipboardCheck } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { subjects, topics } from "@/db/schema";
import { PageHeader } from "@/components/ui/misc";
import { aiConfigured } from "@/server/ai";
import { NewPractice } from "./new-practice";

export const metadata = { title: "תרגול חדש" };

export default async function NewPracticePage() {
  const user = await requireUser();
  const [subs, tps] = await Promise.all([
    db.select({ id: subjects.id, name: subjects.name }).from(subjects).where(eq(subjects.userId, user.id)),
    db.select({ id: topics.id, name: topics.name, subjectId: topics.subjectId }).from(topics).where(eq(topics.userId, user.id)).orderBy(asc(topics.position)),
  ]);
  return (
    <div>
      <PageHeader title="תרגול חדש" description="בחרו נושאים, רמה ומצב — השאלות מותאמות לרמת ההבנה שלך." icon={<ClipboardCheck className="h-5 w-5" />} />
      <Suspense>
        <NewPractice subjects={subs} topics={tps} aiReady={(await aiConfigured())} />
      </Suspense>
    </div>
  );
}
