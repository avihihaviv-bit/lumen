import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { ClipboardCheck, GraduationCap, Layers, Shuffle, Sparkles, Timer, PenLine } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db } from "@/db";
import { quizAttempts, quizzes } from "@/db/schema";
import { Badge, EmptyState, PageHeader, Alert } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { aiConfigured } from "@/server/ai";

export const metadata = { title: "תרגול ומבחנים" };

const MODES = [
  { href: "/practice/new?count=5", icon: Sparkles, title: "בוחן מהיר", body: "5 שאלות קצרות לבדיקת מצב." },
  { href: "/practice/new?adaptive=1", icon: Shuffle, title: "תרגול אדפטיבי", body: "הקושי עולה ויורד לפי התשובות שלך." },
  { href: "/practice/new?mode=exam", icon: Timer, title: "סימולציית מבחן", body: "תנאי מבחן אמיתיים: זמן, ניווט, ללא תשובות עד ההגשה." },
  { href: "/practice/new?source=cards", icon: Layers, title: "מתוך הכרטיסיות", body: "שאלות שנבנות מהכרטיסיות שלך — עובד גם בלי AI." },
  { href: "/practice/new?tab=manual", icon: PenLine, title: "בוחן ידני", body: "כתבו שאלות משלכם ותרגלו אותן." },
  { href: "/sat", icon: GraduationCap, title: "SAT Academy", body: "תרגול בסגנון SAT לפי תחומים." },
];

export default async function PracticePage() {
  const user = await requireUser();
  const attempts = await db
    .select({ a: quizAttempts, q: quizzes })
    .from(quizAttempts)
    .innerJoin(quizzes, eq(quizzes.id, quizAttempts.quizId))
    .where(eq(quizAttempts.userId, user.id))
    .orderBy(desc(quizAttempts.startedAt))
    .limit(30);
  return (
    <div>
      <PageHeader title="מרכז התרגול" description="תרגול עם משוב מיידי, סימולציות מבחן וניתוח טעויות." icon={<ClipboardCheck className="h-5 w-5" />} actions={<LinkButton href="/practice/new">+ תרגול חדש</LinkButton>} />
      {!(await aiConfigured()) && (
        <Alert tone="warning" title="יצירת שאלות עם AI אינה זמינה" className="mb-5">
          אפשר לתרגל מתוך הכרטיסיות שלך, לבנות בוחן ידני או לתרגל ב-SAT Academy ובאקדמיית הטריקים. להפעלת AI הוסיפו מפתח בעמוד מפתחות AI שבתפריט.
        </Alert>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 mb-8">
        {MODES.map((m) => (
          <Link key={m.title} href={m.href} className="card p-5 transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-soft text-primary">
              <m.icon className="h-5 w-5" />
            </span>
            <h2 className="mt-3 font-semibold">{m.title}</h2>
            <p className="mt-1 text-sm text-fg-muted">{m.body}</p>
          </Link>
        ))}
      </div>
      <h2 className="mb-3 font-semibold">היסטוריה</h2>
      {attempts.length === 0 ? (
        <div className="card">
          <EmptyState icon={<ClipboardCheck className="h-6 w-6" />} title="עוד לא תרגלת" description="אחרי כל תרגול תקבל/י דוח עם ניתוח טעויות ותוכנית שיפור." />
        </div>
      ) : (
        <div className="card divide-y divide-border">
          {attempts.map(({ a, q }) => (
            <Link key={a.id} href={a.submittedAt ? `/practice/report/${a.id}` : `/practice/attempt/${a.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-subtle/60">
              <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-sm font-bold ${a.submittedAt ? ((a.score ?? 0) >= 80 ? "bg-success-soft text-success" : (a.score ?? 0) >= 60 ? "bg-primary-soft text-primary" : "bg-warning-soft text-warning") : "bg-subtle text-fg-muted"}`}>
                {a.submittedAt ? Math.round(a.score ?? 0) : "…"}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium truncate">{q.title}</div>
                <div className="text-xs text-fg-muted">
                  {a.startedAt.toLocaleDateString("he-IL", { timeZone: user.prefs.timezone, day: "numeric", month: "short" })} · {a.submittedAt ? `${a.correct} נכונות, ${a.incorrect} שגויות` : "בתהליך — לחצו להמשך"}
                </div>
              </div>
              <div className="flex gap-1.5">
                {a.mode === "exam" && <Badge tone="danger">מבחן</Badge>}
                {q.track === "sat" && <Badge tone="accent">SAT</Badge>}
                {q.track === "trick" && <Badge tone="accent">טריקים</Badge>}
                {q.source === "followup" && <Badge tone="primary">המשך</Badge>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
