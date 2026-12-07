import { redirect } from "next/navigation";
import { Brain, CalendarClock, GraduationCap, Layers, LineChart, Search, Sparkles, Timer } from "lucide-react";
import { getCurrentUser } from "@/server/auth";
import { databaseUrl } from "@/lib/db-url";
import { Logo } from "@/components/shell/logo";
import { LinkButton } from "@/components/ui/button";
import { GuestButton } from "@/components/auth/guest-button";

const features = [
  { icon: Brain, title: "מאמן למידה אישי", body: "תוכנית יומית ריאלית שמתעדפת לפי מבחנים קרובים, רמת הבנה וסיכון שכחה — ומסבירה למה." },
  { icon: Sparkles, title: "מורה AI מנחה", body: "שואל שאלות מכוונות במקום לשפוך תשובות, מזהה תפיסות שגויות ומתאים את ההסבר לרמה שלך." },
  { icon: Layers, title: "כרטיסיות עם חזרה מרווחת", body: "כל כרטיסייה חוזרת בדיוק כשהיא עומדת להישכח." },
  { icon: Timer, title: "סימולציות מבחן", body: "תנאי מבחן אמיתיים, ניתוח טעויות לפי סוג, ותוכנית שיפור עם מבחן המשך." },
  { icon: Search, title: "מרכז מחקר", body: "שיעורים מובנים מבוססי מקורות אמיתיים עם קישורים — בלי מקורות מומצאים." },
  { icon: CalendarClock, title: "מערכת שעות ומבחנים", body: "המערכת, המבחנים והזמן הפנוי שלך מזינים את התוכנית." },
  { icon: GraduationCap, title: "אקדמיות SAT וטריקים", body: "תרגול בסגנון SAT ואוסף טריקים מתמטיים עם הוכחה למה הם עובדים." },
  { icon: LineChart, title: "תובנות אמיתיות", body: "גרפים ותובנות שמבוססים רק על הנתונים שלך." },
];

export default async function Landing() {
  if (await getCurrentUser()) redirect("/dashboard");
  if (!databaseUrl()) redirect("/api/guest");
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <div className="flex gap-2">
          <LinkButton href="/login" variant="ghost">התחברות</LinkButton>
          <LinkButton href="/register">התחילו בחינם</LinkButton>
        </div>
      </header>
      <section className="mx-auto max-w-6xl px-5 pt-10 pb-16 text-center animate-fade-in">
        <span className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary">
          <Sparkles className="h-3.5 w-3.5" /> מערכת הפעלה אישית ללמידה
        </span>
        <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
          מורה פרטי, מאמן ומתכנן לימודים —{" "}
          <span className="bg-clip-text text-transparent hero-gradient">שמכיר אותך באמת</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-fg-muted">
          Lumen לומד מה את/ה יודע/ת, איפה קשה לך ומתי המבחנים — ובונה כל יום תוכנית שמפתחת הבנה אמיתית וזיכרון לטווח ארוך.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <LinkButton href="/register" size="lg">יצירת חשבון</LinkButton>
          <LinkButton href="/login" size="lg" variant="outline">כבר יש לי חשבון</LinkButton>
        </div>
        <GuestButton className="mx-auto mt-4 max-w-xs" />
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-5 pb-20 sm:grid-cols-2 lg:grid-cols-4">
        {features.map((f) => (
          <div key={f.title} className="card p-5 transition-transform hover:-translate-y-0.5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-soft text-primary">
              <f.icon className="h-5 w-5" />
            </span>
            <h3 className="mt-4 font-semibold">{f.title}</h3>
            <p className="mt-1.5 text-sm text-fg-muted leading-relaxed">{f.body}</p>
          </div>
        ))}
      </section>
      <footer className="border-t border-border py-6 text-center text-xs text-fg-subtle">Lumen · נבנה ללומדים</footer>
    </div>
  );
}
