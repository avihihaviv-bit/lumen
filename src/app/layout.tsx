import type { Metadata, Viewport } from "next";
import { Rubik } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { dirOf, getDictionary } from "@/i18n";
import { getLocale } from "@/server/i18n";
import { getCurrentUser } from "@/server/auth";
import { I18nProvider } from "@/components/providers/i18n";
import { ToastProvider } from "@/components/ui/toast";

const rubik = Rubik({ subsets: ["hebrew", "latin"], variable: "--font-rubik", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Lumen — למידה אישית מבוססת AI", template: "%s · Lumen" },
  description: "מורה פרטי, מאמן למידה, כרטיסיות חכמות, סימולציות מבחן ומעקב התקדמות — במקום אחד.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Lumen", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Lets the layout use the whole screen; safe-area padding keeps content clear of the notch and home bar.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0d16" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const user = await getCurrentUser();
  const theme = user?.prefs.theme ?? (await cookies()).get("lumen_theme")?.value ?? "system";
  // Applies the theme before first paint to avoid a flash.
  const themeScript = `(function(){try{var t=${JSON.stringify(theme)};var c=document.cookie.match(/lumen_theme=(\\w+)/);if(c)t=c[1];if(t==='system')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t;}catch(e){}})();`;
  return (
    <html lang={locale} dir={dirOf(locale)} className={rubik.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh">
        <I18nProvider dict={getDictionary(locale)} locale={locale}>
          <ToastProvider>{children}</ToastProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
