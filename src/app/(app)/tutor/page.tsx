import { Suspense } from "react";
import { asc, eq } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { subjects, topics } from "@/db/schema";
import { aiConfigured } from "@/server/ai";
import { TutorClient } from "./tutor-client";

export const metadata = { title: "מורה AI" };

export default async function TutorPage() {
  const user = await requireUser();
  const rows = await db
    .select({ id: topics.id, name: topics.name, subjectName: subjects.name })
    .from(topics)
    .innerJoin(subjects, eq(subjects.id, topics.subjectId))
    .where(eq(topics.userId, user.id))
    .orderBy(asc(subjects.name), asc(topics.position));
  return (
    <Suspense>
      <TutorClient topics={rows} aiReady={(await aiConfigured())} />
    </Suspense>
  );
}
