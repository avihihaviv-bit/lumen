/**
 * Mental-math tricks academy.
 *
 * Provenance: these explanations, proofs and practice questions were written for
 * Lumen. They cover well-known mental-math techniques of the kind featured in short
 * "math hack" video series (such as the "Math Hack Monday" posts on TikTok).
 * We could NOT verify specific episodes, so `sourceUrl` is null and no trick
 * claims to come from the series. When an original episode is verified, add
 * its link to `sourceUrl` (and `sourceVerifiedAt`) — the UI then shows it.
 */
export type TrickQ = { prompt: string; answer: string; explanation: string };
export type Trick = {
  id: string;
  name: string;
  topic: "multiplication" | "squares" | "percent" | "divisibility" | "subtraction";
  difficulty: "easy" | "medium" | "hard";
  summary: string;
  explanation: string;
  why: string;
  principle: string;
  steps: { example: string; work: string[] }[];
  useWhen: string;
  avoidWhen: string;
  mistakes: string[];
  practice: { easy: TrickQ[]; medium: TrickQ[]; hard: TrickQ[] };
  sourceUrl: string | null;
  sourceVerifiedAt: string | null;
};

export const TRICK_TOPICS: Record<Trick["topic"], string> = {
  multiplication: "כפל",
  squares: "ריבועים",
  percent: "אחוזים",
  divisibility: "התחלקות",
  subtraction: "חיסור",
};

export const TRICKS: Trick[] = [
  {
    id: "times-11",
    name: "כפל מספר דו-ספרתי ב-11",
    topic: "multiplication",
    difficulty: "easy",
    summary: "מפרידים את הספרות ומכניסים ביניהן את הסכום שלהן.",
    explanation: "כדי לכפול מספר דו-ספרתי ב-11: כותבים את ספרת העשרות, אחריה את סכום שתי הספרות, ובסוף את ספרת האחדות. אם הסכום 10 או יותר — כותבים רק את ספרת האחדות של הסכום ומוסיפים 1 לספרה השמאלית.",
    why: "11 = 10 + 1, ולכן 11 × (10a + b) = 100a + 10(a + b) + b. הסכום a + b נופל בדיוק במקום העשרות.",
    principle: "חוק הפילוג וערך המקום.",
    steps: [
      { example: "23 × 11", work: ["ספרות: 2 ו-3", "סכום: 2 + 3 = 5", "מכניסים באמצע: 2|5|3 = 253"] },
      { example: "78 × 11", work: ["סכום: 7 + 8 = 15", "כותבים 5 באמצע ומעבירים 1 לשמאל: (7+1)|5|8", "התשובה: 858"] },
    ],
    useWhen: "כשכופלים מספר דו-ספרתי ב-11 (או ב-110, 1.1 — עם הזזת נקודה).",
    avoidWhen: "במספרים תלת-ספרתיים השיטה דורשת הרחבה (סכומי זוגות סמוכים) וקל לטעות — עדיף לחשב 10x + x.",
    mistakes: ["לשכוח את הנשא כשהסכום ≥ 10 (78 × 11 ≠ 7158)", "להחליף את סדר הספרות"],
    practice: {
      easy: [
        { prompt: "34 × 11 = ?", answer: "374", explanation: "3 | 3+4=7 | 4 → 374" },
        { prompt: "52 × 11 = ?", answer: "572", explanation: "5 | 7 | 2 → 572" },
      ],
      medium: [
        { prompt: "67 × 11 = ?", answer: "737", explanation: "6+7=13 → (6+1) | 3 | 7 → 737" },
        { prompt: "89 × 11 = ?", answer: "979", explanation: "8+9=17 → 9 | 7 | 9 → 979" },
      ],
      hard: [
        { prompt: "4.5 × 110 = ?", answer: "495", explanation: "45 × 11 = 495, ו-4.5 × 110 = 45 × 11 = 495" },
        { prompt: "99 × 11 = ?", answer: "1089", explanation: "9+9=18 → (9+1) | 8 | 9 → 1089" },
      ],
    },
    sourceUrl: null,
    sourceVerifiedAt: null,
  },
  {
    id: "square-ending-5",
    name: "ריבוע של מספר שמסתיים ב-5",
    topic: "squares",
    difficulty: "easy",
    summary: "מכפילים את מה שלפני ה-5 בעוקב שלו, וכותבים 25 בסוף.",
    explanation: "כדי לחשב ריבוע של מספר שמסתיים ב-5: לוקחים את המספר שלפני ה-5 (נקרא לו n), כופלים n × (n + 1), ומוסיפים 25 בסוף.",
    why: "(10n + 5)² = 100n² + 100n + 25 = 100·n(n + 1) + 25.",
    principle: "פתיחת סוגריים בנוסחת הכפל המקוצר (a + b)².",
    steps: [
      { example: "35²", work: ["n = 3", "3 × 4 = 12", "מוסיפים 25: 1225"] },
      { example: "115²", work: ["n = 11", "11 × 12 = 132", "מוסיפים 25: 13225"] },
    ],
    useWhen: "בכל ריבוע של מספר שספרת האחדות שלו 5 (גם 7.5² = 56.25).",
    avoidWhen: "למספרים שלא מסתיימים ב-5 — שם צריך טריק אחר (למשל קרבה לעגול).",
    mistakes: ["לכפול n × n במקום n × (n + 1)", "לכתוב 5 במקום 25 בסוף"],
    practice: {
      easy: [
        { prompt: "25² = ?", answer: "625", explanation: "2 × 3 = 6 → 625" },
        { prompt: "45² = ?", answer: "2025", explanation: "4 × 5 = 20 → 2025" },
      ],
      medium: [
        { prompt: "75² = ?", answer: "5625", explanation: "7 × 8 = 56 → 5625" },
        { prompt: "95² = ?", answer: "9025", explanation: "9 × 10 = 90 → 9025" },
      ],
      hard: [
        { prompt: "105² = ?", answer: "11025", explanation: "10 × 11 = 110 → 11025" },
        { prompt: "6.5² = ? (תשובה עשרונית)", answer: "42.25", explanation: "65² = 4225 (6 × 7 = 42), ולכן 6.5² = 42.25" },
      ],
    },
    sourceUrl: null,
    sourceVerifiedAt: null,
  },
  {
    id: "near-100",
    name: "כפל שני מספרים קרובים ל-100",
    topic: "multiplication",
    difficulty: "medium",
    summary: "מחסירים מכל אחד את המרחק של השני מ-100, ומצמידים את מכפלת המרחקים.",
    explanation: "לכל מספר מחשבים כמה חסר לו עד 100 (a ו-b). החלק השמאלי של התשובה: אחד המספרים פחות המרחק של השני. החלק הימני (שתי ספרות): a × b.",
    why: "(100 − a)(100 − b) = 100·(100 − a − b) + ab.",
    principle: "פתיחת סוגריים ושימוש ב-100 כבסיס.",
    steps: [
      { example: "97 × 96", work: ["מרחקים: 3 ו-4", "97 − 4 = 93", "3 × 4 = 12", "תשובה: 9312"] },
      { example: "92 × 88", work: ["מרחקים: 8 ו-12", "92 − 12 = 80", "8 × 12 = 96", "תשובה: 8096"] },
    ],
    useWhen: "כששני המספרים בין ~85 ל-115.",
    avoidWhen: "כשהמרחקים גדולים (המכפלה ab כבר לא דו-ספרתית וקל להתבלבל).",
    mistakes: ["לשכוח לרפד באפס כשמכפלת המרחקים חד-ספרתית (98 × 97 = 9506, לא 956)", "לחבר את המרחקים במקום לכפול"],
    practice: {
      easy: [
        { prompt: "98 × 97 = ?", answer: "9506", explanation: "98 − 3 = 95, 2 × 3 = 06 → 9506" },
        { prompt: "99 × 95 = ?", answer: "9405", explanation: "99 − 5 = 94, 1 × 5 = 05 → 9405" },
      ],
      medium: [
        { prompt: "94 × 93 = ?", answer: "8742", explanation: "94 − 7 = 87, 6 × 7 = 42 → 8742" },
        { prompt: "91 × 96 = ?", answer: "8736", explanation: "91 − 4 = 87, 9 × 4 = 36 → 8736" },
      ],
      hard: [
        { prompt: "103 × 104 = ?", answer: "10712", explanation: "מעל 100: 103 + 4 = 107, 3 × 4 = 12 → 10712" },
        { prompt: "89 × 92 = ?", answer: "8188", explanation: "89 − 8 = 81, 11 × 8 = 88 → 8188" },
      ],
    },
    sourceUrl: null,
    sourceVerifiedAt: null,
  },
  {
    id: "percent-swap",
    name: "החלפת אחוזים",
    topic: "percent",
    difficulty: "easy",
    summary: "x% מ-y שווה ל-y% מ-x — בוחרים את הכיוון הקל.",
    explanation: "כשמחשבים אחוז ממספר, אפשר להחליף את התפקידים: 8% מ-50 זה בדיוק 50% מ-8, כלומר 4.",
    why: "x% מ-y = (x/100)·y = (y/100)·x = y% מ-x. כפל הוא חילופי.",
    principle: "חוק החילוף בכפל.",
    steps: [
      { example: "16% מ-25", work: ["מחליפים: 25% מ-16", "רבע מ-16 = 4"] },
      { example: "7% מ-300", work: ["מחליפים: 300% מ-7", "3 × 7 = 21"] },
    ],
    useWhen: "כשאחד המספרים 'נוח' כאחוז (10, 20, 25, 50, 200…).",
    avoidWhen: "כששני המספרים לא נוחים — אז עדיף לפרק (למשל 17% = 10% + 5% + 2%).",
    mistakes: ["לבלבל בין 'x% מ-y' לבין 'x הוא כמה אחוז מ-y'"],
    practice: {
      easy: [
        { prompt: "4% מ-75 = ?", answer: "3", explanation: "75% מ-4 = 3" },
        { prompt: "18% מ-50 = ?", answer: "9", explanation: "50% מ-18 = 9" },
      ],
      medium: [
        { prompt: "12% מ-25 = ?", answer: "3", explanation: "25% מ-12 = 3" },
        { prompt: "36% מ-200 = ?", answer: "72", explanation: "200% מ-36 = 72" },
      ],
      hard: [
        { prompt: "64% מ-12.5 = ?", answer: "8", explanation: "12.5% מ-64 = 64/8 = 8" },
        { prompt: "28% מ-75 = ?", answer: "21", explanation: "75% מ-28 = 21" },
      ],
    },
    sourceUrl: null,
    sourceVerifiedAt: null,
  },
  {
    id: "difference-squares",
    name: "כפל מספרים סימטריים סביב מספר עגול",
    topic: "multiplication",
    difficulty: "medium",
    summary: "(m − d)(m + d) = m² − d².",
    explanation: "כששני מספרים נמצאים באותו מרחק ממספר עגול (למשל 48 ו-52 סביב 50), המכפלה שלהם היא ריבוע המספר העגול פחות ריבוע המרחק.",
    why: "זוהי נוסחת הפרש ריבועים: (m − d)(m + d) = m² − d².",
    principle: "נוסחת הכפל המקוצר — הפרש ריבועים.",
    steps: [
      { example: "48 × 52", work: ["אמצע: 50, מרחק: 2", "50² − 2² = 2500 − 4 = 2496"] },
      { example: "97 × 103", work: ["אמצע: 100, מרחק: 3", "10000 − 9 = 9991"] },
    ],
    useWhen: "כשהמספרים במרחק שווה ממספר שקל לרבע.",
    avoidWhen: "כשהממוצע לא עגול — אז החישוב של m² עצמו קשה.",
    mistakes: ["לחבר d² במקום להחסיר", "לבחור אמצע לא נכון כשההפרש בין המספרים אי-זוגי"],
    practice: {
      easy: [
        { prompt: "19 × 21 = ?", answer: "399", explanation: "20² − 1 = 399" },
        { prompt: "29 × 31 = ?", answer: "899", explanation: "30² − 1 = 899" },
      ],
      medium: [
        { prompt: "46 × 54 = ?", answer: "2484", explanation: "50² − 4² = 2500 − 16 = 2484" },
        { prompt: "67 × 73 = ?", answer: "4891", explanation: "70² − 3² = 4900 − 9 = 4891" },
      ],
      hard: [
        { prompt: "195 × 205 = ?", answer: "39975", explanation: "200² − 5² = 40000 − 25 = 39975" },
        { prompt: "8.8 × 9.2 = ?", answer: "80.96", explanation: "9² − 0.2² = 81 − 0.04 = 80.96" },
      ],
    },
    sourceUrl: null,
    sourceVerifiedAt: null,
  },
  {
    id: "from-1000",
    name: "חיסור מ-1000",
    topic: "subtraction",
    difficulty: "easy",
    summary: "כל ספרה מ-9, והאחרונה מ-10.",
    explanation: "כדי לחשב 1000 פחות מספר תלת-ספרתי: מחסירים כל ספרה מ-9, ואת ספרת האחדות מ-10. עובד גם ל-100, 10000 וכן הלאה.",
    why: "1000 = 999 + 1. חיסור מ-999 לא דורש 'פריטה' (כל ספרה מ-9), ואז מוסיפים 1 — וזה שקול לחיסור הספרה האחרונה מ-10.",
    principle: "פירוק מספר עגול ל-999…9 + 1.",
    steps: [
      { example: "1000 − 367", work: ["9 − 3 = 6", "9 − 6 = 3", "10 − 7 = 3", "תשובה: 633"] },
      { example: "10000 − 2486", work: ["9−2, 9−4, 9−8, 10−6", "תשובה: 7514"] },
    ],
    useWhen: "בחישובי עודף, השלמה למספר עגול ובחיסורים מ-100/1000/10000.",
    avoidWhen: "כשהמספר מסתיים ב-0 — אז מתייחסים לספרה האחרונה שאינה 0 כ'אחרונה' (1000 − 340: 9−3, 10−4, 0 → 660).",
    mistakes: ["להחסיר גם את ספרת האחדות מ-9", "מספר שמסתיים ב-0"],
    practice: {
      easy: [
        { prompt: "1000 − 456 = ?", answer: "544", explanation: "9−4=5, 9−5=4, 10−6=4" },
        { prompt: "100 − 37 = ?", answer: "63", explanation: "9−3=6, 10−7=3" },
      ],
      medium: [
        { prompt: "1000 − 829 = ?", answer: "171", explanation: "9−8=1, 9−2=7, 10−9=1" },
        { prompt: "10000 − 3751 = ?", answer: "6249", explanation: "9−3, 9−7, 9−5, 10−1" },
      ],
      hard: [
        { prompt: "1000 − 470 = ?", answer: "530", explanation: "האחרונה שאינה 0 היא 7: 9−4=5, 10−7=3, ואפס בסוף → 530" },
        { prompt: "100000 − 45678 = ?", answer: "54322", explanation: "9−4, 9−5, 9−6, 9−7, 10−8" },
      ],
    },
    sourceUrl: null,
    sourceVerifiedAt: null,
  },
  {
    id: "double-halve",
    name: "הכפלה וחציה",
    topic: "multiplication",
    difficulty: "easy",
    summary: "מכפילים גורם אחד ומחצים את השני עד שהתרגיל קל.",
    explanation: "אם מכפילים את אחד הגורמים פי 2 ומחלקים את השני ב-2 — המכפלה לא משתנה. ממשיכים עד שמגיעים ל-10, 100 או מספר נוח.",
    why: "a × b = (2a) × (b/2).",
    principle: "שימור מכפלה (חוק הקיבוץ).",
    steps: [
      { example: "16 × 25", work: ["8 × 50", "4 × 100 = 400"] },
      { example: "35 × 14", work: ["70 × 7 = 490"] },
    ],
    useWhen: "כשאחד הגורמים זוגי והשני מסתיים ב-5 או 25.",
    avoidWhen: "כשהחציה יוצרת שברים לא נוחים.",
    mistakes: ["להכפיל את שני הגורמים", "לחצות מספר אי-זוגי ולהתבלבל בשבר"],
    practice: {
      easy: [
        { prompt: "14 × 15 = ?", answer: "210", explanation: "7 × 30 = 210" },
        { prompt: "18 × 50 = ?", answer: "900", explanation: "9 × 100 = 900" },
      ],
      medium: [
        { prompt: "24 × 125 = ?", answer: "3000", explanation: "12 × 250 = 6 × 500 = 3 × 1000" },
        { prompt: "45 × 16 = ?", answer: "720", explanation: "90 × 8 = 720" },
      ],
      hard: [
        { prompt: "3.5 × 48 = ?", answer: "168", explanation: "7 × 24 = 168" },
        { prompt: "32 × 375 = ?", answer: "12000", explanation: "16 × 750 = 8 × 1500 = 4 × 3000 = 12000" },
      ],
    },
    sourceUrl: null,
    sourceVerifiedAt: null,
  },
  {
    id: "div-3-9",
    name: "התחלקות ב-3 וב-9",
    topic: "divisibility",
    difficulty: "easy",
    summary: "מספר מתחלק ב-3 (או 9) אם סכום ספרותיו מתחלק ב-3 (או 9).",
    explanation: "סוכמים את ספרות המספר. אם הסכום מתחלק ב-3 — גם המספר; אם הסכום מתחלק ב-9 — גם המספר. אפשר לחזור על התהליך עד שמגיעים לספרה אחת.",
    why: "10 ≡ 1 (mod 9), ולכן כל ספרה 'שווה' לעצמה בשארית: 10^k ≡ 1. השארית של המספר בחלוקה ל-9 (ול-3) שווה לשארית של סכום הספרות.",
    principle: "חשבון מודולרי.",
    steps: [
      { example: "האם 4,371 מתחלק ב-9?", work: ["4 + 3 + 7 + 1 = 15", "15 לא מתחלק ב-9 → לא", "15 מתחלק ב-3 → מתחלק ב-3"] },
    ],
    useWhen: "בפירוק לגורמים, צמצום שברים ובדיקת תוצאות.",
    avoidWhen: "לא מתאים להתחלקות ב-7 או 11 — להן יש כללים אחרים.",
    mistakes: ["להסיק התחלקות ב-9 מכך שהסכום מתחלק ב-3"],
    practice: {
      easy: [
        { prompt: "מה סכום הספרות של 5,814? (ומכאן: מתחלק ב-9?)", answer: "18", explanation: "5+8+1+4 = 18, מתחלק ב-9 → כן" },
        { prompt: "מה השארית של 1,234 בחלוקה ל-9?", answer: "1", explanation: "1+2+3+4 = 10 → 1+0 = 1" },
      ],
      medium: [
        { prompt: "איזו ספרה צריך להוסיף בסוף 4,57_ כדי שהמספר יתחלק ב-9? (0-9)", answer: "2", explanation: "4+5+7 = 16, נחוץ 18 → 2" },
        { prompt: "מה השארית של 987,654 בחלוקה ל-3?", answer: "0", explanation: "9+8+7+6+5+4 = 39 → מתחלק ב-3 → שארית 0" },
      ],
      hard: [
        { prompt: "מה השארית של 123,456,789 בחלוקה ל-9?", answer: "0", explanation: "סכום הספרות 45 → מתחלק ב-9" },
        { prompt: "מה השארית של 2,222,222 בחלוקה ל-9?", answer: "5", explanation: "7 × 2 = 14 → 1+4 = 5" },
      ],
    },
    sourceUrl: null,
    sourceVerifiedAt: null,
  },
  {
    id: "square-near-50",
    name: "ריבוע של מספר קרוב ל-50",
    topic: "squares",
    difficulty: "medium",
    summary: "(25 ± d) הם המאות, ו-d² הן שתי הספרות האחרונות.",
    explanation: "עבור מספר 50 ± d: מוסיפים או מחסירים את d מ-25 — זה מספר המאות. שתי הספרות האחרונות הן d² (עם אפס מוביל אם צריך).",
    why: "(50 + d)² = 2500 + 100d + d² = 100·(25 + d) + d².",
    principle: "פתיחת סוגריים (a + b)² עם בסיס 50.",
    steps: [
      { example: "53²", work: ["25 + 3 = 28", "3² = 09", "תשובה: 2809"] },
      { example: "46²", work: ["25 − 4 = 21", "4² = 16", "תשובה: 2116"] },
    ],
    useWhen: "למספרים בין 40 ל-60.",
    avoidWhen: "כש-d ≥ 10, d² כבר תלת-ספרתי וצריך להעביר נשא.",
    mistakes: ["לשכוח את האפס המוביל (53² = 2809, לא 289)", "להוסיף d במקום להחסיר מתחת ל-50"],
    practice: {
      easy: [
        { prompt: "51² = ?", answer: "2601", explanation: "26 | 01" },
        { prompt: "48² = ?", answer: "2304", explanation: "23 | 04" },
      ],
      medium: [
        { prompt: "57² = ?", answer: "3249", explanation: "32 | 49" },
        { prompt: "43² = ?", answer: "1849", explanation: "18 | 49" },
      ],
      hard: [
        { prompt: "59² = ?", answer: "3481", explanation: "34 | 81" },
        { prompt: "41² = ?", answer: "1681", explanation: "16 | 81" },
      ],
    },
    sourceUrl: null,
    sourceVerifiedAt: null,
  },
  {
    id: "div-11",
    name: "התחלקות ב-11",
    topic: "divisibility",
    difficulty: "hard",
    summary: "סכום לסירוגין של הספרות — אם מתחלק ב-11, גם המספר.",
    explanation: "מחברים ומחסירים את הספרות לסירוגין מימין לשמאל (+ − + − …). אם התוצאה 0 או מתחלקת ב-11 — המספר מתחלק ב-11.",
    why: "10 ≡ −1 (mod 11), ולכן 10^k ≡ (−1)^k: הספרות נכנסות בסימנים מתחלפים.",
    principle: "חשבון מודולרי.",
    steps: [{ example: "האם 918,082 מתחלק ב-11?", work: ["מימין: 2 − 8 + 0 − 8 + 1 − 9 = −22", "−22 מתחלק ב-11 → כן"] }],
    useWhen: "בצמצום שברים ובפירוק לגורמים של מספרים גדולים.",
    avoidWhen: "כשצריך את המנה עצמה, לא רק לבדוק התחלקות.",
    mistakes: ["להתחיל את הסירוגין מהצד הלא נכון (לא משנה לשאלת ההתחלקות, אבל משנה את השארית)"],
    practice: {
      easy: [
        { prompt: "מה הסכום לסירוגין של 121 (מימין: + − +)?", answer: "0", explanation: "1 − 2 + 1 = 0 → מתחלק ב-11" },
        { prompt: "מה הסכום לסירוגין של 2,728 (מימין: + − + −)?", answer: "11", explanation: "8 − 2 + 7 − 2 = 11 → מתחלק" },
      ],
      medium: [
        { prompt: "מה השארית של 1,001 בחלוקה ל-11?", answer: "0", explanation: "1 − 0 + 0 − 1 = 0" },
        { prompt: "מה השארית של 135 בחלוקה ל-11?", answer: "3", explanation: "5 − 3 + 1 = 3" },
      ],
      hard: [
        { prompt: "איזו ספרה x הופכת את 5x6 למתחלק ב-11? (0-9)", answer: "0", explanation: "6 − x + 5 = 11 − x → מתחלק כש-x = 0 (506 = 11 × 46)" },
        { prompt: "מה השארית של 987,654,321 בחלוקה ל-11?", answer: "5", explanation: "1−2+3−4+5−6+7−8+9 = 5" },
      ],
    },
    sourceUrl: null,
    sourceVerifiedAt: null,
  },
];
