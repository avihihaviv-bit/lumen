import { asc, eq } from "drizzle-orm";
import { Mic } from "lucide-react";
import { db } from "@/db";
import { subjects } from "@/db/schema";
import { requireUser } from "@/server/auth";
import { aiConfigured } from "@/server/ai";
import { PageHeader } from "@/components/ui/misc";
import { CaptureClient } from "@/components/capture/capture-client";

export const metadata = { title: "הקלטה וסיכום" };

/** Turn a live lesson, a YouTube video or pasted text into notes, then into a podcast, flashcards and a quiz. */
export default async function CapturePage() {
  const user = await requireUser();
  const [subs, aiReady] = await Promise.all([
    db.select({ id: subjects.id, name: subjects.name }).from(subjects).where(eq(subjects.userId, user.id)).orderBy(asc(subjects.createdAt)),
    aiConfigured(),
  ]);
  return (
    <div className="max-w-4xl">
      <PageHeader title="הקלטה וסיכום" description="מקליטים שיעור, מדביקים קישור YouTube או טקסט, ומקבלים סיכום מסודר. ממנו אפשר ליצור פודקאסט, כרטיסיות, בוחן ולשאול שאלות." icon={<Mic className="h-5 w-5" />} />
      <CaptureClient subjects={subs} aiReady={aiReady} />
    </div>
  );
}
