import { notFound } from "next/navigation";
import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { ChevronRight, ExternalLink, ShieldCheck, ShieldAlert } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { exams, folders, materials, researchSources, subjects, topics } from "@/db/schema";
import { Markdown } from "@/components/markdown";
import { Badge, Alert } from "@/components/ui/misc";
import { MaterialActions } from "@/components/library/material-view";
import { MaterialStudy } from "@/components/library/material-study";
import { TYPE_LABEL, type MaterialDraft } from "@/components/library/material-editor";
import { aiConfigured } from "@/server/ai";

function youtubeId(url: string | null) {
  if (!url) return null;
  const m = url.match(/(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  return m?.[1] ?? null;
}

export default async function MaterialPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const user = await requireUser();
  const [row] = await db
    .select({ m: materials, subjectName: subjects.name, topicName: topics.name })
    .from(materials)
    .leftJoin(subjects, eq(subjects.id, materials.subjectId))
    .leftJoin(topics, eq(topics.id, materials.topicId))
    .where(and(eq(materials.id, id), eq(materials.userId, user.id)));
  if (!row) notFound();
  const m = row.m;
  const [sources, subs, tps, ex, fl] = await Promise.all([
    db.select().from(researchSources).where(and(eq(researchSources.materialId, id), eq(researchSources.userId, user.id))),
    db.select({ id: subjects.id, name: subjects.name }).from(subjects).where(eq(subjects.userId, user.id)),
    db.select({ id: topics.id, name: topics.name, subjectId: topics.subjectId }).from(topics).where(eq(topics.userId, user.id)),
    db.select({ id: exams.id, name: exams.title }).from(exams).where(eq(exams.userId, user.id)),
    db.select({ id: folders.id, name: folders.name }).from(folders).where(eq(folders.userId, user.id)),
  ]);
  const yt = youtubeId(m.sourceUrl);
  const aiReady = await aiConfigured();
  const draft: MaterialDraft & { id: string } = {
    id: m.id,
    type: m.type as MaterialDraft["type"],
    title: m.title,
    content: m.content,
    sourceUrl: m.sourceUrl ?? "",
    subjectId: m.subjectId,
    topicId: m.topicId,
    examId: m.examId,
    folderId: m.folderId,
    cornell: m.data.cornell,
  };
  const c = m.data.cornell;

  return (
    <div className="max-w-4xl">
      <Link href="/library" className="mb-3 inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg">
        <ChevronRight className="h-4 w-4 ltr:rotate-180" /> לספרייה
      </Link>
      <div className="card p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <Badge tone="primary">{TYPE_LABEL[m.type] ?? m.type}</Badge>
          {m.origin !== "user" && <Badge tone="accent">{m.origin === "research" ? "נוצר במרכז המחקר" : "נוצר עם AI"}</Badge>}
          {row.subjectName && <Badge>{row.subjectName}</Badge>}
          {row.topicName && <Badge>{row.topicName}</Badge>}
        </div>
        <h1 className="text-2xl font-bold" dir="auto">
          {m.title}
        </h1>
        <p className="text-xs text-fg-subtle mt-1">עודכן {m.updatedAt.toLocaleString("he-IL", { timeZone: user.prefs.timezone, dateStyle: "medium", timeStyle: "short" })}</p>
        <div className="mt-4">
          <MaterialActions draft={draft} subjects={subs} topics={tps} exams={ex} folders={fl} aiReady={aiReady} content={m.content} />
        </div>
      </div>

      {m.sourceUrl && (
        <div className="card mt-4 p-4">
          {yt ? (
            <div className="aspect-video overflow-hidden rounded-xl">
              <iframe src={`https://www.youtube-nocookie.com/embed/${yt}`} title={m.title} className="h-full w-full" allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen loading="lazy" />
            </div>
          ) : null}
          <a href={m.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm text-primary break-all" dir="ltr">
            <ExternalLink className="h-4 w-4 shrink-0" /> {m.sourceUrl}
          </a>
        </div>
      )}

      {m.type === "cornell" && c ? (
        <div className="card mt-4 overflow-hidden">
          <div className="grid sm:grid-cols-[1fr_2fr]">
            <div className="border-b sm:border-b-0 sm:border-e border-border bg-subtle/50 p-5">
              <div className="text-xs font-semibold text-fg-muted mb-2">שאלות מפתח</div>
              <Markdown text={c.cues || "—"} />
            </div>
            <div className="p-5">
              <div className="text-xs font-semibold text-fg-muted mb-2">הערות</div>
              <Markdown text={c.notes || "—"} />
            </div>
          </div>
          <div className="border-t border-border p-5">
            <div className="text-xs font-semibold text-fg-muted mb-1">מילות מפתח</div>
            <p className="text-sm">{c.keywords || "—"}</p>
          </div>
          <div className="border-t border-border bg-primary-soft/30 p-5">
            <div className="text-xs font-semibold text-fg-muted mb-1">סיכום</div>
            <Markdown text={c.summary || "—"} />
          </div>
        </div>
      ) : m.content.trim() ? (
        <div className="card mt-4 p-5 sm:p-7">
          <Markdown text={m.content} />
        </div>
      ) : null}

      {(m.content.trim() || c) && <MaterialStudy id={m.id} podcast={m.data.podcast} transcript={m.data.transcript} aiReady={aiReady} />}

      {m.data.lesson?.uncertain && m.data.lesson.uncertain.length > 0 && (
        <Alert tone="warning" title="מידע שלא אומת במלואו" className="mt-4">
          <ul className="list-disc ps-5 mt-1 space-y-0.5">
            {m.data.lesson.uncertain.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ul>
        </Alert>
      )}

      {(m.origin === "research" || sources.length > 0) && (
        <div className="card mt-4 p-5">
          <h2 className="font-semibold mb-3 flex items-center gap-2">
            {sources.length ? <ShieldCheck className="h-4 w-4 text-success" /> : <ShieldAlert className="h-4 w-4 text-warning" />} מקורות
          </h2>
          {sources.length ? (
            <ul className="space-y-3">
              {sources.map((s, i) => (
                <li key={s.id} className="text-sm">
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">
                    [{i + 1}] {s.title || s.url}
                  </a>
                  <div className="text-xs text-fg-subtle break-all" dir="ltr">
                    {s.url}
                  </div>
                  {s.citedText && <blockquote className="mt-1 border-s-2 border-border ps-2 text-xs text-fg-muted line-clamp-3">{s.citedText}</blockquote>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fg-muted">השיעור נוצר ללא חיפוש ברשת, ולכן אין מקורות חיצוניים. התייחסו לתוכן כהסבר כללי שכדאי לאמת.</p>
          )}
        </div>
      )}
    </div>
  );
}
