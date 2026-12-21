import Link from "next/link";
import { Languages } from "lucide-react";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui/misc";

export const metadata = { title: "אנגלית" };

const LESSONS = [
  { id: "english-v3", title: "V3 · הצורה השלישית", desc: "Past Participle, פעלים לא רגילים לפי משפחות" },
  { id: "simple-tenses", title: "זמני Simple", desc: "Present · Past · Future Simple" },
  { id: "conditionals", title: "Conditionals 0 · 1 · 2", desc: "משפטי תנאי — מתי ואיך" },
  { id: "argumentative-essay", title: "כתיבה טיעונית", desc: "מבנה, thesis, PEEL ומילות קישור" },
];

/** English lessons: each one is a presentation with tips, common mistakes and practice. */
export default async function EnglishPage({ searchParams }: { searchParams: Promise<{ l?: string }> }) {
  const user = await requireUser();
  const { l } = await searchParams;
  const current = LESSONS.find((x) => x.id === l) ?? LESSONS[0];
  const theme = user.prefs.theme === "dark" || user.prefs.theme === "light" ? `?theme=${user.prefs.theme}` : "";
  return (
    <div>
      <PageHeader title="אנגלית" description="בכל שיעור: מצגת, דף טיפים וטעויות נפוצות, ותרגילים עם משוב מיידי." icon={<Languages className="h-5 w-5" />} />
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {LESSONS.map((x) => (
          <Link
            key={x.id}
            href={`/english?l=${x.id}`}
            className={`card p-3 transition-colors ${x.id === current.id ? "border-primary bg-primary-soft ring-2 ring-primary" : "hover:bg-subtle"}`}
            aria-current={x.id === current.id ? "page" : undefined}
          >
            <div className="text-sm font-semibold">{x.title}</div>
            <div className="mt-0.5 text-xs text-fg-muted">{x.desc}</div>
          </Link>
        ))}
      </div>
      <iframe
        key={current.id}
        src={`/lessons/english.html${theme}#${current.id}`}
        title={current.title}
        className="card h-[calc(100dvh-15rem)] min-h-[560px] w-full overflow-hidden p-0"
      />
    </div>
  );
}
