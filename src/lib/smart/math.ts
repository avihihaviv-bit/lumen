/**
 * Math exercise generators for the Smart Study trainers.
 * Every exercise is generated with its exact answer, a worked solution, graded hints,
 * and a check that recognises common mistakes — nothing is guessed.
 */

export const MATH_TOPICS = [
  { key: "fractions", he: "שברים", how: "מכנה משותף, ואז חיבור/חיסור מונים" },
  { key: "equations", he: "משוואות", how: "בידוד x: פעולה הפוכה בשני האגפים" },
  { key: "percent", he: "אחוזים", how: "אחוז = חלקי 100, כפול הכמות" },
  { key: "order", he: "סדר פעולות", how: "סוגריים, כפל/חילוק, ואז חיבור/חיסור" },
  { key: "signed", he: "מספרים מכוונים", how: "כללי סימנים: מינוס כפול מינוס = פלוס" },
  { key: "area", he: "שטחים", how: "נוסחת השטח של הצורה" },
  { key: "powers", he: "חזקות", how: "כפל המספר בעצמו לפי המעריך" },
] as const;
export type MathTopic = (typeof MATH_TOPICS)[number]["key"];
export type Level = 1 | 2 | 3;
export const topicHe = (t: string) => MATH_TOPICS.find((x) => x.key === t)?.he ?? t;

export type Answer = { kind: "number"; value: number } | { kind: "fraction"; n: number; d: number };
export type MathProblem = {
  id: string;
  topic: MathTopic;
  level: Level;
  prompt: string;
  answer: Answer;
  answerText: string;
  steps: { text: string; why: string }[];
  hints: string[];
  /** Recognises a typical wrong answer and explains it. */
  diagnose: (given: number) => string | null;
};

const rnd = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];
const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
const lcm = (a: number, b: number) => Math.abs(a * b) / gcd(a, b);
const fr = (n: number, d: number) => {
  const g = gcd(n, d) || 1;
  const s = d < 0 ? -1 : 1;
  return { n: (s * n) / g, d: (s * d) / g };
};
const ftext = (n: number, d: number) => (d === 1 ? `${n}` : `${n}/${d}`);
const neg = (x: number) => (x < 0 ? `(${x})` : `${x}`);
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const uid = () => Math.random().toString(36).slice(2, 9);

/** Reads the student's answer: integer, decimal, fraction ("5/6") or mixed ("1 1/2"). */
export function parseAnswer(raw: string): number | null {
  const s = raw
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .trim()
    .replace(/[\u2212\u2013]/g, "-")
    // 1,125 is a thousand and more; 1,5 is one and a half.
    .replace(/^(-?\d{1,3})((?:,\d{3})+)(?!\d)/, (_, a: string, b: string) => a + b.replace(/,/g, ""))
    .replace(/,/g, ".").replace(/\s+/g, " ")
    // "x = 5/2", and a unit after the number: 12 ש״ח, 20 מ״ר, 5 cm.
    .replace(/^[a-zA-Zא-ת] ?= ?/, "")
    .replace(/^(-?[\d./ -]*\d) ?(?:%|₪|\$|°|[a-zA-Zא-ת][^\d]*)$/, "$1");
  if (!s) return null;
  let m = s.match(/^(-?\d+) (\d+)\/(\d+)$/);
  if (m) {
    const w = Number(m[1]);
    const f = Number(m[2]) / Number(m[3]);
    return Number(m[3]) === 0 ? null : w < 0 || s.startsWith("-") ? w - f : w + f;
  }
  m = s.match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)$/);
  if (m) return Number(m[2]) === 0 ? null : Number(m[1]) / Number(m[2]);
  m = s.match(/^(-?\d+(?:\.\d+)?)$/);
  return m ? Number(m[1]) : null;
}

export const answerValue = (a: Answer) => (a.kind === "number" ? a.value : a.n / a.d);
export function checkAnswer(p: MathProblem, raw: string): { ok: boolean; value: number | null; diagnosis: string | null } {
  const v = parseAnswer(raw);
  if (v === null) return { ok: false, value: null, diagnosis: "לא הצלחתי לקרוא את התשובה. כתבו מספר, שבר (כמו 5/6) או מספר עשרוני." };
  const ok = near(v, answerValue(p.answer));
  return { ok, value: v, diagnosis: ok ? null : p.diagnose(v) };
}

function fractions(level: Level): MathProblem {
  const sub = level === 3 && Math.random() < 0.6;
  let b: number, d: number;
  if (level === 1) b = d = pick([3, 4, 5, 6, 7, 8, 9]);
  else if (level === 2) [b, d] = pick([[2, 3], [2, 5], [3, 4], [4, 6], [3, 5], [2, 7], [4, 5]] as const);
  else [b, d] = pick([[6, 8], [4, 10], [6, 9], [8, 12], [5, 6], [9, 12], [10, 15]] as const);
  const a = rnd(1, b - 1);
  const c = rnd(1, d - 1);
  const L = level === 1 ? b : lcm(b, d);
  const A = (a * L) / b;
  const C = (c * L) / d;
  const op = sub ? "−" : "+";
  const raw = sub ? A - C : A + C;
  const r = fr(raw, L);
  const steps =
    level === 1
      ? [
          { text: `המכנים שווים (${b}), אז ${sub ? "מחסרים" : "מחברים"} רק את המונים: ${a} ${op} ${c} = ${raw}`, why: "כשהחלקים באותו גודל, סופרים כמה חלקים יש — המכנה (גודל החלק) לא משתנה." },
          { text: `התוצאה: ${ftext(raw, L)}${r.d !== L ? ` = ${ftext(r.n, r.d)} (מצמצמים)` : ""}`, why: "מצמצמים כשיש למונה ולמכנה מחלק משותף." },
        ]
      : [
          { text: `מכנה משותף ל-${b} ול-${d}: ${L}`, why: "אפשר לחבר רק חלקים באותו גודל, אז מביאים את שני השברים לאותו מכנה." },
          { text: `${a}/${b} = ${A}/${L}  ,  ${c}/${d} = ${C}/${L}`, why: `מרחיבים: כופלים מונה ומכנה באותו מספר (${L / b} ו-${L / d}), כך שהערך לא משתנה.` },
          { text: `${A}/${L} ${op} ${C}/${L} = ${raw}/${L}`, why: "עכשיו המכנים שווים — מחשבים רק את המונים." },
          ...(r.d !== L ? [{ text: `מצמצמים: ${raw}/${L} = ${ftext(r.n, r.d)}`, why: "מחלקים מונה ומכנה במחלק המשותף הגדול." }] : []),
        ];
  return {
    id: uid(),
    topic: "fractions",
    level,
    prompt: `${a}/${b} ${op} ${c}/${d} = ?`,
    answer: { kind: "fraction", ...r },
    answerText: ftext(r.n, r.d),
    steps,
    hints: level === 1 ? ["המכנים זהים — מה קורה למכנה?", `חשבו ${a} ${op} ${c} במונה, והשאירו את המכנה ${b}.`] : [`מצאו מספר ששני המכנים (${b} ו-${d}) מתחלקים בו.`, `המכנה המשותף הוא ${L}. כמה זה ${a}/${b} עם מכנה ${L}?`],
    diagnose: (g) => {
      if (!sub && near(g, (a + c) / (b + d))) return "חיברתם מונה עם מונה ומכנה עם מכנה. אסור! קודם מכנה משותף, ואז מחברים רק את המונים.";
      if (sub && near(g, (a - c) / (b - d || 1))) return "חיסרתם גם את המכנים. מחסרים רק מונים, אחרי שמביאים למכנה משותף.";
      if (level > 1 && near(g, (sub ? a - c : a + c) / L)) return "הבאתם למכנה משותף אבל שכחתם להרחיב את המונים. כשמכפילים את המכנה, צריך להכפיל גם את המונה.";
      return null;
    },
  };
}

function equations(level: Level): MathProblem {
  const x = rnd(-6, 12) || 3;
  if (level === 3) {
    const a = rnd(3, 7);
    const c = rnd(1, a - 2);
    const b = rnd(-9, 9) || 2;
    const d = (a - c) * x + b;
    return {
      id: uid(),
      topic: "equations",
      level,
      prompt: `${a}x ${b < 0 ? "−" : "+"} ${Math.abs(b)} = ${c}x${d === 0 ? "" : ` ${d < 0 ? "−" : "+"} ${Math.abs(d)}`}   ·   x = ?`,
      answer: { kind: "number", value: x },
      answerText: `${x}`,
      steps: [
        { text: `מעבירים את ${c}x לאגף שמאל: ${a}x − ${c}x ${b < 0 ? "−" : "+"} ${Math.abs(b)} = ${d}`, why: "רוצים את כל ה-x בצד אחד: מחסירים " + `${c}x משני האגפים.` },
        { text: `${a - c}x ${b < 0 ? "−" : "+"} ${Math.abs(b)} = ${d}`, why: "מכנסים איברים דומים." },
        { text: `${a - c}x = ${d - b}`, why: `${b < 0 ? "מוסיפים" : "מחסירים"} ${Math.abs(b)} משני האגפים (פעולה הפוכה).` },
        { text: `x = ${d - b} ÷ ${a - c} = ${x}`, why: `מחלקים ב-${a - c} כדי לקבל x לבד.` },
        { text: `בדיקה: ${a}·${neg(x)} ${b < 0 ? "−" : "+"} ${Math.abs(b)} = ${a * x + b} , ${c}·${neg(x)} ${d < 0 ? "−" : "+"} ${Math.abs(d)} = ${c * x + d} ✓`, why: "מציבים את x במשוואה המקורית — שני האגפים שווים." },
      ],
      hints: ["העבירו את כל האיברים עם x לאגף אחד ואת המספרים לאגף השני.", `אחרי ההעברה מקבלים ${a - c}x = ${d - b}.`],
      diagnose: (g) => (near(g, (d + b) / (a - c)) ? "טעות סימן בהעברת אגף: כשמעבירים מספר לצד השני, הסימן שלו מתהפך." : near(g, (d - b) / (a + c)) ? `כשמעבירים ${c}x לצד השני מחסירים אותו (${a} − ${c}), לא מחברים.` : null),
    };
  }
  const a = level === 1 ? 1 : rnd(2, 9);
  const b = level === 1 ? rnd(1, 20) : rnd(-12, 15) || 4;
  const c = a * x + b;
  const lhs = `${a === 1 ? "" : a}x ${b < 0 ? "−" : "+"} ${Math.abs(b)}`;
  return {
    id: uid(),
    topic: "equations",
    level,
    prompt: `${lhs} = ${c}   ·   x = ?`,
    answer: { kind: "number", value: x },
    answerText: `${x}`,
    steps: [
      { text: `${a === 1 ? "" : a}x = ${c} ${b < 0 ? "+" : "−"} ${Math.abs(b)} = ${c - b}`, why: `${b < 0 ? "מוסיפים" : "מחסירים"} ${Math.abs(b)} משני האגפים כדי להשאיר את ה-x לבד.` },
      ...(a !== 1 ? [{ text: `x = ${c - b} ÷ ${a} = ${x}`, why: `x מוכפל ב-${a}, אז מחלקים את שני האגפים ב-${a}.` }] : []),
      { text: `בדיקה: ${a === 1 ? "" : `${a}·`}${neg(x)} ${b < 0 ? "−" : "+"} ${Math.abs(b)} = ${c} ✓`, why: "תמיד בודקים במשוואה המקורית." },
    ],
    hints: [`מה צריך לעשות לשני האגפים כדי להיפטר מה-${b < 0 ? "−" : "+"}${Math.abs(b)}?`, a !== 1 ? `אחרי זה: ${a}x = ${c - b}. מה הפעולה ההפוכה לכפל?` : `x = ${c} ${b < 0 ? "+" : "−"} ${Math.abs(b)}`],
    diagnose: (g) => (near(g, (c + b) / a) ? "טעות סימן: כשמעבירים את המספר לאגף השני, הסימן מתהפך (פלוס הופך למינוס)." : a !== 1 && near(g, c - b) ? `שכחתם לחלק ב-${a}. ${a}x = ${c - b}, אז x = ${c - b} ÷ ${a}.` : a !== 1 && near(g, (c - b) * a) ? "כפלתם במקום לחלק. הפעולה ההפוכה לכפל היא חילוק." : null),
  };
}

function percent(level: Level): MathProblem {
  if (level === 3) {
    const price = pick([80, 120, 150, 200, 240, 300, 450]);
    const p = pick([10, 20, 25, 30, 40]);
    const off = (price * p) / 100;
    return {
      id: uid(),
      topic: "percent",
      level,
      prompt: `חולצה עולה ${price} ₪ ויש עליה הנחה של ${p}%. כמה תשלמו?`,
      answer: { kind: "number", value: price - off },
      answerText: `${price - off}`,
      steps: [
        { text: `ההנחה: ${p}% מ-${price} = ${price} · ${p}/100 = ${off} ₪`, why: "אחוז = חלק מ-100. מחשבים כמה שקלים שווה ההנחה." },
        { text: `המחיר: ${price} − ${off} = ${price - off} ₪`, why: "הנחה מורידים מהמחיר המקורי." },
        { text: `דרך קצרה: משלמים ${100 - p}% ← ${price} · ${(100 - p) / 100} = ${price - off}`, why: "אם מורידים " + `${p}%, נשארים ${100 - p}%.` },
      ],
      hints: [`קודם חשבו כמה שקלים זה ${p}% מ-${price}.`, `ההנחה היא ${off} ₪. עכשיו מה נשאר?`],
      diagnose: (g) => (near(g, off) ? "חישבתם רק את ההנחה. השאלה היא כמה משלמים — צריך להחסיר אותה מהמחיר." : near(g, price - p) ? `הורדתם ${p} שקלים במקום ${p} אחוזים.` : near(g, price + off) ? "הוספתם את ההנחה במקום להוריד אותה." : null),
    };
  }
  const p = level === 1 ? pick([10, 50, 25, 20]) : pick([15, 30, 75, 35, 40, 12, 60]);
  const n = level === 1 ? pick([40, 60, 80, 120, 200, 300]) : pick([40, 60, 80, 120, 140, 200, 250, 360]);
  const v = (n * p) / 100;
  return {
    id: uid(),
    topic: "percent",
    level,
    prompt: `${p}% מ-${n} = ?`,
    answer: { kind: "number", value: v },
    answerText: `${v}`,
    steps: [
      { text: `${p}% = ${p}/100 = ${p / 100}`, why: "\"אחוז\" פירושו חלק מתוך 100." },
      { text: `${n} · ${p / 100} = ${v}`, why: "\"מ-\" באחוזים פירושו כפל." },
      ...(p % 10 === 0 ? [{ text: `בדרך מהירה: 10% מ-${n} = ${n / 10}, כפול ${p / 10} = ${v}`, why: "10% = לחלק ב-10. זו דרך טובה לבדוק." }] : []),
    ],
    hints: ["מה פירוש המילה אחוז? חלק מתוך...", `חשבו ${n} · ${p} ואז חלקו ב-100.`],
    diagnose: (g) => (near(g, n * p) ? "שכחתם לחלק ב-100. אחוז הוא חלק ממאה." : near(g, n / p) ? "חילקתם במקום לכפול. 'אחוזים מ-' פירושו כפל." : null),
  };
}

function order(level: Level): MathProblem {
  if (level === 1) {
    const a = rnd(2, 12), b = rnd(2, 9), c = rnd(2, 9);
    const v = a + b * c;
    return {
      id: uid(), topic: "order", level, prompt: `${a} + ${b} × ${c} = ?`, answer: { kind: "number", value: v }, answerText: `${v}`,
      steps: [ { text: `קודם כפל: ${b} × ${c} = ${b * c}`, why: "כפל וחילוק קודמים לחיבור וחיסור." }, { text: `אחר כך חיבור: ${a} + ${b * c} = ${v}`, why: "" } ],
      hints: ["איזו פעולה עושים קודם — חיבור או כפל?", `קודם ${b} × ${c}.`],
      diagnose: (g) => (near(g, (a + b) * c) ? "חישבתם משמאל לימין. כפל קודם לחיבור!" : null),
    };
  }
  if (level === 2) {
    const a = rnd(2, 9), b = rnd(2, 9), c = rnd(2, 6), d = rnd(1, 9);
    const v = (a + b) * c - d;
    return {
      id: uid(), topic: "order", level, prompt: `(${a} + ${b}) × ${c} − ${d} = ?`, answer: { kind: "number", value: v }, answerText: `${v}`,
      steps: [ { text: `סוגריים: ${a} + ${b} = ${a + b}`, why: "סוגריים תמיד קודמים." }, { text: `כפל: ${a + b} × ${c} = ${(a + b) * c}`, why: "כפל לפני חיסור." }, { text: `חיסור: ${(a + b) * c} − ${d} = ${v}`, why: "" } ],
      hints: ["מה עושים קודם כשיש סוגריים?", `(${a} + ${b}) = ${a + b}. עכשיו ${a + b} × ${c}...`],
      diagnose: (g) => (near(g, a + b * c - d) ? "התעלמתם מהסוגריים. מה שבסוגריים מחשבים קודם." : near(g, (a + b) * (c - d)) ? "חיסרתם לפני הכפל. כפל קודם לחיסור." : null),
    };
  }
  const b = rnd(2, 6), c = rnd(2, 6), e = pick([2, 3, 4]), d = e * rnd(2, 6), a = rnd(b * c, b * c + 15);
  const v = a - b * c + d / e;
  return {
    id: uid(), topic: "order", level, prompt: `${a} − ${b} × ${c} + ${d} ÷ ${e} = ?`, answer: { kind: "number", value: v }, answerText: `${v}`,
    steps: [ { text: `כפל וחילוק: ${b} × ${c} = ${b * c} , ${d} ÷ ${e} = ${d / e}`, why: "כפל וחילוק לפני חיבור וחיסור." }, { text: `${a} − ${b * c} + ${d / e} = ${v}`, why: "חיבור וחיסור משמאל לימין." } ],
    hints: ["סמנו את הכפל ואת החילוק — הם קודמים.", `${b} × ${c} = ${b * c} ו-${d} ÷ ${e} = ${d / e}.`],
    diagnose: (g) => (near(g, a - b * c - d / e) || near(g, a - (b * c + d / e)) ? "אחרי החישובים, חיבור וחיסור עושים משמאל לימין: " + `${a} − ${b * c} ואז + ${d / e}.` : near(g, ((a - b) * c + d) / e) ? "חישבתם הכל משמאל לימין. כפל וחילוק קודמים!" : null),
  };
}

function signed(level: Level): MathProblem {
  const a = rnd(2, 15), b = rnd(2, 15);
  const kind = level === 1 ? "add" : level === 2 ? pick(["mul", "sub"]) : pick(["mix", "mul3"]);
  let prompt: string, v: number, steps: MathProblem["steps"], wrong: number[];
  if (kind === "add") {
    prompt = `(−${a}) + ${b} = ?`; v = -a + b;
    steps = [{ text: `מתחילים ב-−${a} על ציר המספרים וזזים ${b} ימינה`, why: "חיבור מספר חיובי = תזוזה ימינה." }, { text: `= ${v}`, why: a === b ? "אותו ערך בסימנים הפוכים: הם מבטלים זה את זה." : a > b ? "המספר השלילי גדול יותר בערכו, לכן התוצאה שלילית." : "החיובי גדול יותר בערכו, לכן התוצאה חיובית." }];
    wrong = [a + b, -(a + b), a - b];
  } else if (kind === "sub") {
    prompt = `${a} − (−${b}) = ?`; v = a + b;
    steps = [{ text: `מינוס של מינוס הוא פלוס: ${a} − (−${b}) = ${a} + ${b}`, why: "להחסיר חוב = להוסיף." }, { text: `= ${v}`, why: "" }];
    wrong = [a - b];
  } else if (kind === "mul") {
    prompt = `(−${a}) × (−${b}) = ?`; v = a * b;
    steps = [{ text: `${a} × ${b} = ${a * b}`, why: "קודם מכפילים בלי סימנים." }, { text: `מינוס × מינוס = פלוס ← ${v}`, why: "שני סימנים זהים נותנים תוצאה חיובית." }];
    wrong = [-a * b];
  } else if (kind === "mul3") {
    const c = rnd(2, 5);
    prompt = `(−${a}) × ${c} × (−${b}) = ?`; v = a * b * c;
    steps = [{ text: `${a} × ${c} × ${b} = ${a * b * c}`, why: "מכפילים את הערכים." }, { text: `שני מינוסים ← התוצאה חיובית: ${v}`, why: "מספר זוגי של מינוסים = חיובי." }];
    wrong = [-a * b * c];
  } else {
    const c = rnd(2, 6);
    prompt = `−${a} + (−${c}) × ${b} = ?`; v = -a - c * b;
    steps = [{ text: `כפל קודם: (−${c}) × ${b} = −${c * b}`, why: "מינוס כפול פלוס = מינוס." }, { text: `−${a} + (−${c * b}) = ${v}`, why: "חיבור שני מספרים שליליים — מתרחקים עוד שמאלה." }];
    wrong = [-a + c * b, (-a - c) * b, a + c * b];
  }
  return {
    id: uid(), topic: "signed", level, prompt, answer: { kind: "number", value: v }, answerText: `${v}`, steps,
    hints: ["דמיינו ציר מספרים, או חשבו על חוב (מינוס) ורווח (פלוס).", "כלל: סימנים זהים בכפל ← פלוס; שונים ← מינוס."],
    diagnose: (g) => (wrong.some((w) => near(g, w)) ? (near(g, -v) ? "המספר נכון אבל הסימן הפוך. בדקו את כללי הסימנים." : "טעות בכללי הסימנים — עברו על השלבים בהסבר.") : null),
  };
}

function area(level: Level): MathProblem {
  if (level === 1) {
    const a = rnd(3, 15), b = rnd(2, 12);
    return {
      id: uid(), topic: "area", level, prompt: `מלבן באורך ${a} ס״מ וברוחב ${b} ס״מ. מה השטח (סמ״ר)?`, answer: { kind: "number", value: a * b }, answerText: `${a * b}`,
      steps: [{ text: `שטח מלבן = אורך × רוחב = ${a} × ${b} = ${a * b} סמ״ר`, why: "שטח = כמה ריבועים של 1×1 נכנסים בצורה." }],
      hints: ["מה הנוסחה לשטח מלבן?", `${a} × ${b}`],
      diagnose: (g) => (near(g, 2 * (a + b)) ? "חישבתם היקף (סכום הצלעות) במקום שטח." : near(g, a + b) ? "חיברתם את הצלעות. שטח מלבן = כפל." : null),
    };
  }
  if (level === 2) {
    const b = 2 * rnd(2, 9), h = rnd(3, 12);
    return {
      id: uid(), topic: "area", level, prompt: `משולש עם בסיס ${b} ס״מ וגובה ${h} ס״מ. מה השטח (סמ״ר)?`, answer: { kind: "number", value: (b * h) / 2 }, answerText: `${(b * h) / 2}`,
      steps: [{ text: `שטח משולש = (בסיס × גובה) ÷ 2`, why: "משולש הוא חצי ממלבן עם אותו בסיס וגובה." }, { text: `(${b} × ${h}) ÷ 2 = ${(b * h) / 2} סמ״ר`, why: "" }],
      hints: ["משולש הוא חצי ממה?", `חשבו ${b} × ${h} ואז...`],
      diagnose: (g) => (near(g, b * h) ? "שכחתם לחלק ב-2. משולש הוא חצי מלבן." : null),
    };
  }
  const a = rnd(4, 12), c = a + 2 * rnd(1, 4), h = rnd(3, 9);
  const v = ((a + c) * h) / 2;
  return {
    id: uid(), topic: "area", level, prompt: `טרפז עם בסיסים ${a} ס״מ ו-${c} ס״מ וגובה ${h} ס״מ. מה השטח (סמ״ר)?`, answer: { kind: "number", value: v }, answerText: `${v}`,
    steps: [{ text: "שטח טרפז = (בסיס + בסיס) × גובה ÷ 2", why: "ממוצע הבסיסים כפול הגובה." }, { text: `(${a} + ${c}) × ${h} ÷ 2 = ${a + c} × ${h} ÷ 2 = ${v}`, why: "" }],
    hints: ["חברו את שני הבסיסים.", `(${a + c}) × ${h} ÷ 2`],
    diagnose: (g) => (near(g, (a + c) * h) ? "שכחתם לחלק ב-2." : near(g, a * c * h / 2) || near(g, a * c) ? "את הבסיסים מחברים, לא כופלים." : null),
  };
}

function powers(level: Level): MathProblem {
  if (level === 3) {
    const base = pick([2, 3, 10]);
    const m = rnd(2, 4), n = rnd(1, 3);
    const v = base ** (m + n);
    return {
      id: uid(), topic: "powers", level, prompt: `${base}^${m} × ${base}^${n} = ?`, answer: { kind: "number", value: v }, answerText: `${v}`,
      steps: [{ text: `בכפל חזקות עם אותו בסיס מחברים מעריכים: ${base}^${m + n}`, why: `${base}^${m} זה ${m} פעמים ${base}, ועוד ${n} פעמים — ביחד ${m + n}.` }, { text: `${base}^${m + n} = ${v}`, why: "" }],
      hints: ["מה קורה למעריכים כשכופלים חזקות עם אותו בסיס?", `${base}^${m + n}`],
      diagnose: (g) => (near(g, base ** (m * n)) ? "כפלתם את המעריכים. בכפל חזקות מחברים אותם." : null),
    };
  }
  const base = level === 1 ? rnd(2, 12) : pick([2, 3, 4, 5]);
  const e = level === 1 ? 2 : rnd(3, base === 2 ? 6 : 4);
  const v = base ** e;
  return {
    id: uid(), topic: "powers", level, prompt: `${base}^${e} = ?`, answer: { kind: "number", value: v }, answerText: `${v}`,
    steps: [{ text: `${Array(e).fill(base).join(" × ")} = ${v}`, why: `חזקה ${e} = כופלים את ${base} בעצמו ${e} פעמים.` }],
    hints: ["חזקה היא כפל חוזר, לא כפל במעריך.", `${Array(e).fill(base).join(" × ")}`],
    diagnose: (g) => (near(g, base * e) ? `כפלתם ${base} ב-${e}. חזקה פירושה ${base} כפול עצמו ${e} פעמים.` : null),
  };
}

const GEN: Record<MathTopic, (l: Level) => MathProblem> = { fractions, equations, percent, order, signed, area, powers };
export function makeProblem(topic: MathTopic, level: Level): MathProblem {
  const p = GEN[topic](level);
  const right = answerValue(p.answer);
  // A "typical mistake" can coincide with the right answer (2² = 2·2, a 4×4 square): never call that a mistake.
  const diagnose = p.diagnose;
  return { ...p, diagnose: (g) => (near(g, right) ? null : diagnose(g)) };
}
export const randomTopic = () => pick(MATH_TOPICS).key;
