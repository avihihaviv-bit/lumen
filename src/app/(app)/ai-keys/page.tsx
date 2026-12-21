import { KeyRound, ShieldCheck } from "lucide-react";
import { requireUser } from "@/server/auth";
import { savedKeyList } from "@/server/ai";
import { PageHeader } from "@/components/ui/misc";
import { AIKeysCard } from "@/components/settings/ai-keys";

export const metadata = { title: "מפתחות AI" };

export default async function AIKeysPage() {
  const u = await requireUser();
  const saved = await savedKeyList(u.id);
  return (
    <div className="max-w-3xl">
      <PageHeader title="מפתחות AI" description="הדביקו מפתח של Gemini, Groq או OpenRouter — והמורה, המאמן, הכרטיסיות והבחנים יעבדו איתו." icon={<KeyRound className="h-5 w-5" />} />
      <AIKeysCard saved={saved} />
      <div className="card mt-6 space-y-2 p-5 text-sm">
        <p className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="h-4 w-4 text-success" /> איך זה עובד
        </p>
        <p className="text-fg-muted">• מספיק מפתח אחד. Gemini ו-Groq נותנים מפתח חינמי.</p>
        <p className="text-fg-muted">• אם יש כמה מפתחות, משתמשים בראשון שעובד; אם הוא נגמר או עמוס — עוברים לבא בתור.</p>
        <p className="text-fg-muted">• המפתח נשמר מוצפן בשרת ולא נשלח חזרה לדפדפן — רואים רק את 4 התווים האחרונים.</p>
        <p className="text-fg-muted">• חיפוש ברשת (מרכז המחקר) עובד עם Gemini.</p>
      </div>
    </div>
  );
}
