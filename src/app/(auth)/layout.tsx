import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/server/auth";
import { Logo } from "@/components/shell/logo";
import { databaseUrl } from "@/lib/db-url";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getCurrentUser()) redirect("/dashboard");
  // Demo mode: no accounts to log into — go straight in as a guest.
  if (!databaseUrl()) redirect("/api/guest");
  return (
    <div className="min-h-dvh grid lg:grid-cols-2">
      <div className="flex flex-col justify-center px-5 py-10 sm:px-10">
        <Link href="/" className="mb-10 self-start">
          <Logo />
        </Link>
        <div className="w-full max-w-sm mx-auto lg:mx-0 animate-fade-in">{children}</div>
      </div>
      <div className="hidden lg:flex hero-gradient relative overflow-hidden items-center justify-center p-12 text-white">
        <div className="absolute -top-24 -start-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute bottom-0 end-0 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
        <div className="relative max-w-md">
          <h2 className="text-3xl font-bold leading-snug">לומדים חכם יותר, לא יותר קשה.</h2>
          <ul className="mt-8 space-y-4 text-white/90">
            {[
              "תוכנית יומית שמתעדפת לפי מבחנים, חולשות וסיכון שכחה",
              "חזרה מרווחת שמתזמנת כל כרטיסייה לרגע הנכון",
              "סימולציות מבחן עם ניתוח טעויות ותוכנית שיפור",
              "מורה AI שמנחה אותך לחשוב — לא רק נותן תשובות",
            ].map((t) => (
              <li key={t} className="flex gap-3">
                <span className="mt-1.5 h-2 w-2 rounded-full bg-white shrink-0" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
