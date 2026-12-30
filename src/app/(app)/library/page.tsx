import { Suspense } from "react";
import { and, asc, count, desc, eq, ilike, isNull, or, type SQL } from "drizzle-orm";
import { Library } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { exams, folders, materials, subjects, topics } from "@/db/schema";
import { PageHeader } from "@/components/ui/misc";
import { LibraryClient } from "@/components/library/library-client";
import { aiConfigured } from "@/server/ai";

export const metadata = { title: "ספרייה" };
const isId = (s?: string) => !!s && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

export default async function LibraryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const conds: SQL[] = [eq(materials.userId, user.id)];
  if (sp.q?.trim()) {
    const term = `%${sp.q.trim().replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    conds.push(or(ilike(materials.title, term), ilike(materials.content, term))!);
  }
  if (sp.type) conds.push(eq(materials.type, sp.type));
  if (isId(sp.subject)) conds.push(eq(materials.subjectId, sp.subject!));
  if (sp.folder === "none") conds.push(isNull(materials.folderId));
  else if (isId(sp.folder)) conds.push(eq(materials.folderId, sp.folder!));

  const [rows, fl, subs, tps, ex, counts] = await Promise.all([
    db
      .select({ m: materials, subjectName: subjects.name, topicName: topics.name })
      .from(materials)
      .leftJoin(subjects, eq(subjects.id, materials.subjectId))
      .leftJoin(topics, eq(topics.id, materials.topicId))
      .where(and(...conds))
      .orderBy(desc(materials.updatedAt))
      .limit(200),
    db.select({ id: folders.id, name: folders.name }).from(folders).where(eq(folders.userId, user.id)).orderBy(asc(folders.name)),
    db.select({ id: subjects.id, name: subjects.name }).from(subjects).where(eq(subjects.userId, user.id)),
    db.select({ id: topics.id, name: topics.name, subjectId: topics.subjectId }).from(topics).where(eq(topics.userId, user.id)),
    db.select({ id: exams.id, name: exams.title }).from(exams).where(eq(exams.userId, user.id)),
    db.select({ folderId: materials.folderId, n: count() }).from(materials).where(eq(materials.userId, user.id)).groupBy(materials.folderId),
  ]);
  return (
    <div>
      <PageHeader title="הספרייה האישית" description="כל חומרי הלמידה שלך — מסודרים, ניתנים לחיפוש ולעריכה." icon={<Library className="h-5 w-5" />} />
      <Suspense>
        <LibraryClient
          aiReady={(await aiConfigured())}
          folders={fl}
          subjects={subs}
          topics={tps}
          exams={ex}
          counts={Object.fromEntries(counts.filter((c) => c.folderId).map((c) => [c.folderId!, c.n]))}
          items={rows.map(({ m, subjectName, topicName }) => ({
            id: m.id,
            type: m.type,
            title: m.title,
            preview: m.content.replace(/[#*>`|_-]/g, " ").replace(/\s+/g, " ").slice(0, 200),
            subjectName,
            topicName,
            folderId: m.folderId,
            origin: m.origin,
            updated: m.updatedAt.toLocaleDateString("he-IL", { timeZone: user.prefs.timezone, day: "numeric", month: "short" }),
            sourceUrl: m.sourceUrl,
          }))}
        />
      </Suspense>
    </div>
  );
}
