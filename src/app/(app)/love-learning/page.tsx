import Link from "next/link";
import { Heart, Sparkles, Target, Puzzle, Users, Battery, TrendingUp, ChevronLeft, Lightbulb, Clock } from "lucide-react";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui/misc";

export const metadata = { title: "איך לאהוב ללמוד" };

type Idea = { icon: typeof Heart; title: string; why: string; try: string; href?: string; cta?: string };

const IDEAS: Idea[] = [
  {
    icon: Lightbulb,
    title: "תתחילו משאלה, לא מפרק",
    why: "סקרנות נדלקת כשיש פער בין מה שאתם יודעים למה שאתם רוצים לדעת. \"למה השמיים כחולים?\" מעניין יותר מ\"פרק 4: פיזור אור\".",
    try: "לפני כל נושא, כתבו שאלה אחת שבאמת מעניינת אתכם עליו, וחפשו לה תשובה תוך כדי למידה.",
    href: "/tutor",
    cta: "לשאול את המורה",
  },
  {
    icon: Target,
    title: "ניצחונות קטנים, כל יום",
    why: "תחושת התקדמות היא אחד הדברים הכי מניעים שיש. משימה ענקית מרתיעה; משימה של 10 דקות מרגישה אפשרית ומשאירה טעם של עוד.",
    try: "קבעו יעד זעיר להיום (10 כרטיסיות, תרגיל אחד) וסמנו אותו כשסיימתם.",
    href: "/flashcards",
    cta: "10 כרטיסיות עכשיו",
  },
  {
    icon: Puzzle,
    title: "אתגר בגובה הנכון",
    why: "קל מדי משעמם, קשה מדי מתסכל. הכיף נמצא בדיוק באמצע — מספיק קשה כדי להתאמץ, מספיק קל כדי להצליח.",
    try: "אם משעמם — קפצו לשאלה קשה יותר. אם מתסכל — חזרו צעד אחורה לדוגמה פתורה.",
    href: "/practice",
    cta: "לתרגול",
  },
  {
    icon: Sparkles,
    title: "חברו את זה למה שאתם אוהבים",
    why: "חומר שמתחבר לתחביבים, למטרות או לחיים שלכם נזכר טוב יותר ומרגיש פחות כמו חובה.",
    try: "בקשו מהמורה AI הסבר דרך משהו שאתם אוהבים: כדורגל, מוזיקה, משחקים, בישול.",
    href: "/tutor",
    cta: "הסבר בדרך שלי",
  },
  {
    icon: Heart,
    title: "תנו לעצמכם בחירה",
    why: "כשאנחנו מרגישים שאנחנו בוחרים — מה ללמוד קודם, באיזו שיטה — המוטיבציה הפנימית עולה.",
    try: "בחרו היום שיטה חדשה: הסבר בשיטת פיינמן, Blurting, או סיכום קורנל.",
    href: "/methods",
    cta: "לבחור שיטה",
  },
  {
    icon: TrendingUp,
    title: "טעויות הן חלק מהדרך",
    why: "המוח לומד הכי הרבה כשהוא מתאמץ להיזכר וטועה. טעות היא לא סימן שאתם \"לא טובים בזה\" — היא בדיוק המקום שבו הלמידה קורית.",
    try: "אחרי בוחן, אל תסתכלו רק על הציון — עברו על כל טעות ושאלו: מה בדיוק התבלבל לי?",
  },
  {
    icon: Users,
    title: "ללמד מישהו אחר",
    why: "כשמסבירים למישהו, מגלים מה באמת מבינים — ומרגישים מסוגלים. זו גם דרך חברתית ונעימה ללמוד.",
    try: "הסבירו נושא לחבר, להורה, או למורה ה-AI בתפקיד \"תלמיד מבולבל\".",
    href: "/methods",
    cta: "שיטת פיינמן",
  },
  {
    icon: Battery,
    title: "גוף רענן, ראש פתוח",
    why: "קשה לאהוב משהו כשאתם עייפים ורעבים. שינה, הפסקות ותנועה משפיעים ישירות על הריכוז והזיכרון.",
    try: "עבדו 25 דקות, הפסקה של 5 עם תזוזה. אל תוותרו על שינה לטובת עוד שעת שינון.",
  },
];

const MYTHS = [
  { myth: "\"או שאתה טוב בזה או שלא\"", truth: "יכולות מתפתחות עם תרגול נכון. רוב מי ש\"טוב במתמטיקה\" פשוט תרגל יותר ובדרך טובה יותר." },
  { myth: "\"צריך מוטיבציה כדי להתחיל\"", truth: "לרוב זה הפוך — מתחילים בצעד קטן, והמוטיבציה מגיעה תוך כדי." },
  { myth: "\"לקרוא שוב ושוב זה ללמוד\"", truth: "קריאה חוזרת מרגישה מוכרת אבל נשכחת מהר. לשלוף מהזיכרון (כרטיסיות, בוחן עצמי) עובד הרבה יותר טוב." },
];

export default async function LoveLearningPage() {
  await requireUser();
  return (
    <div className="space-y-8">
      <PageHeader title="איך לאהוב ללמוד" description="לא צריך להיוולד עם אהבה ללמידה — אפשר לבנות אותה. הנה רעיונות שעובדים, וכל אחד עם צעד קטן לנסות עכשיו." icon={<Heart className="h-5 w-5" />} />

      <section className="rounded-2xl bg-gradient-to-l from-violet-600 to-indigo-600 p-6 text-white shadow-sm">
        <p className="text-lg font-semibold">הסוד הקטן</p>
        <p className="mt-2 max-w-2xl text-sm opacity-90">
          אנשים לא אוהבים ללמוד כי זה קל להם — הם אוהבים ללמוד כי הם מרגישים שהם מתקדמים, שיש להם בחירה, ושזה קשור למשהו שחשוב להם. את שלושת הדברים האלה אפשר ליצור בכוונה.
        </p>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">8 דרכים להתאהב בלמידה</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {IDEAS.map((i, n) => (
            <div key={i.title} className="card flex flex-col p-5">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                  <i.icon className="h-4 w-4" />
                </span>
                <h3 className="font-semibold">
                  {n + 1}. {i.title}
                </h3>
              </div>
              <p className="mt-3 text-sm text-fg-muted">{i.why}</p>
              <p className="mt-3 rounded-lg bg-subtle p-3 text-sm">
                <b>נסו עכשיו: </b>
                {i.try}
              </p>
              {i.href && (
                <Link href={i.href} className="mt-3 inline-flex items-center gap-1 self-start text-sm font-medium text-primary hover:underline">
                  {i.cta} <ChevronLeft className="h-4 w-4 ltr:rotate-180" />
                </Link>
              )}
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">מיתוסים שהורגים את הכיף</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {MYTHS.map((m) => (
            <div key={m.myth} className="card p-5">
              <p className="font-semibold text-danger line-through decoration-1">{m.myth}</p>
              <p className="mt-2 text-sm">{m.truth}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="card p-6">
        <div className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold">אתגר 5 הדקות</h2>
        </div>
        <ol className="mt-3 list-decimal space-y-1 ps-5 text-sm">
          <li>בחרו נושא אחד שקצת מסקרן אתכם.</li>
          <li>כתבו שאלה אחת שאתם רוצים לדעת עליו.</li>
          <li>למדו 5 דקות בלבד — מותר להפסיק אחר כך.</li>
          <li>כתבו משפט אחד: מה למדתי עכשיו?</li>
        </ol>
        <p className="mt-3 text-xs text-fg-muted">ברוב הפעמים תרצו להמשיך. ואם לא — עשיתם 5 דקות יותר מאתמול, וזה ניצחון.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/scroly/feed" className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-fg">
            להתחיל עם Scroll to Learn
          </Link>
          <Link href="/coach" className="rounded-xl border border-border px-4 py-2 text-sm font-medium">
            לבנות תוכנית עם המאמן
          </Link>
        </div>
      </section>
    </div>
  );
}
