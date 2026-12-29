/**
 * Physics problems for problem-based learning (g = 10 N/kg, as in Israeli grade 8),
 * and data for the visual-learning trainer (force arrows, energy bars).
 * Numbers are generated so that answers are exact.
 */

const rnd = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];
const uid = () => Math.random().toString(36).slice(2, 9);
const shuffle = <T,>(xs: T[]) => [...xs].sort(() => Math.random() - 0.5);

export const FORMULAS = {
  ek: { text: "Ek = ½·m·v²", he: "אנרגיה קינטית" },
  ep: { text: "Ep = m·g·h", he: "אנרגיית גובה" },
  ee: { text: "Ee = ½·k·x²", he: "אנרגיה אלסטית" },
  hooke: { text: "F = k·x", he: "חוק הוק" },
  newton2: { text: "F = m·a", he: "החוק השני של ניוטון" },
  weight: { text: "W = m·g", he: "משקל" },
  conserve: { text: "m·g·h = ½·m·v²", he: "שימור אנרגיה" },
} as const;
export type FormulaKey = keyof typeof FORMULAS;

export type PhysProblem = {
  id: string;
  family: FormulaKey;
  topic: "כוחות" | "אנרגיה";
  text: string;
  givens: { sym: string; value: string }[];
  /** what is asked — the right option is `asked` */
  asked: string;
  askedOptions: string[];
  formula: FormulaKey;
  formulaOptions: FormulaKey[];
  answer: number;
  unit: string;
  substitution: string;
  hints: string[];
  check: string;
  /** typical wrong numeric answers → explanation */
  wrong: { value: number; why: string }[];
};

const QTY = ["Ek (אנרגיה קינטית)", "Ep (אנרגיית גובה)", "Ee (אנרגיה אלסטית)", "F (כוח)", "a (תאוצה)", "W (משקל)", "v (מהירות)", "x (התארכות)", "m (מסה)"];
const opts = (right: string) => shuffle([right, ...shuffle(QTY.filter((q) => q !== right)).slice(0, 3)]);
const fopts = (right: FormulaKey) => shuffle([right, ...shuffle((Object.keys(FORMULAS) as FormulaKey[]).filter((f) => f !== right)).slice(0, 3)]);

function make(family: FormulaKey): PhysProblem {
  switch (family) {
    case "ek": {
      const m = pick([2, 4, 6, 8, 10, 0.5]), v = pick([2, 3, 4, 5, 6, 10]);
      const ans = 0.5 * m * v * v;
      return { id: uid(), family, topic: "אנרגיה", text: `כדור במסה ${m} kg נע במהירות ${v} m/s. מה האנרגיה הקינטית שלו?`, givens: [{ sym: "m", value: `${m} kg` }, { sym: "v", value: `${v} m/s` }], asked: "Ek (אנרגיה קינטית)", askedOptions: opts("Ek (אנרגיה קינטית)"), formula: "ek", formulaOptions: fopts("ek"), answer: ans, unit: "J", substitution: `Ek = ½ · ${m} · ${v}² = ½ · ${m} · ${v * v} = ${ans} J`, hints: ["הגוף זז — איזו אנרגיה קשורה לתנועה?", `Ek = ½·m·v². שימו לב: המהירות בריבוע — ${v}² = ${v * v}.`], check: "בדיקה: מהירות כפולה הייתה נותנת אנרגיה פי 4.", wrong: [{ value: 0.5 * m * v, why: "שכחתם להעלות את המהירות בריבוע." }, { value: m * v * v, why: "שכחתם את החצי (½)." }, { value: 0.25 * m * m * v * v, why: "העליתם בריבוע גם את ½·m. רק המהירות בריבוע." }] };
    }
    case "ep": {
      const m = pick([1, 2, 3, 5, 0.5, 4]), h = pick([2, 3, 5, 10, 12, 20]);
      const ans = m * 10 * h;
      return { id: uid(), family, topic: "אנרגיה", text: `ספר במסה ${m} kg מונח על מדף בגובה ${h} m מעל הרצפה. מה אנרגיית הגובה שלו ביחס לרצפה? (g = 10 N/kg)`, givens: [{ sym: "m", value: `${m} kg` }, { sym: "h", value: `${h} m` }, { sym: "g", value: "10 N/kg" }], asked: "Ep (אנרגיית גובה)", askedOptions: opts("Ep (אנרגיית גובה)"), formula: "ep", formulaOptions: fopts("ep"), answer: ans, unit: "J", substitution: `Ep = ${m} · 10 · ${h} = ${ans} J`, hints: ["הגוף נמצא בגובה ולא זז — איזו אנרגיה יש לו?", "Ep = m·g·h, עם g = 10."], check: "בדיקה: פי 2 גובה = פי 2 אנרגיה.", wrong: [{ value: m * h, why: "שכחתם את g = 10." }, { value: 0.5 * m * 10 * h, why: "אין ½ בנוסחת אנרגיית הגובה. ½ שייך לאנרגיה קינטית ואלסטית." }] };
    }
    case "ee": {
      const k = pick([100, 200, 400, 500, 800]), xcm = pick([5, 10, 20]);
      const x = xcm / 100, ans = 0.5 * k * x * x;
      return { id: uid(), family, topic: "אנרגיה", text: `קפיץ עם קבוע ${k} N/m נמתח ב-${xcm} ס״מ. כמה אנרגיה אלסטית אגורה בו?`, givens: [{ sym: "k", value: `${k} N/m` }, { sym: "x", value: `${xcm} cm = ${x} m` }], asked: "Ee (אנרגיה אלסטית)", askedOptions: opts("Ee (אנרגיה אלסטית)"), formula: "ee", formulaOptions: fopts("ee"), answer: +ans.toFixed(4), unit: "J", substitution: `Ee = ½ · ${k} · ${x}² = ½ · ${k} · ${+(x * x).toFixed(4)} = ${+ans.toFixed(4)} J`, hints: [`קודם הפכו ס״מ למטרים: ${xcm} cm = ${x} m.`, "Ee = ½·k·x²"], check: "יחידות: N/m · m² = N·m = J ✓", wrong: [{ value: 0.5 * k * xcm * xcm, why: "לא המרתם ס״מ למטרים. ביחידות SI התארכות במטרים." }, { value: k * x, why: "חישבתם כוח (F = k·x), לא אנרגיה." }, { value: 0.5 * k * x, why: "שכחתם להעלות את ההתארכות בריבוע." }] };
    }
    case "hooke": {
      const k = pick([50, 100, 200, 250, 400]), xcm = pick([2, 4, 5, 10, 20]);
      const x = xcm / 100, ans = +(k * x).toFixed(4);
      return { id: uid(), family, topic: "כוחות", text: `קפיץ עם קבוע ${k} N/m נמתח ב-${xcm} ס״מ. מה הכוח האלסטי שהקפיץ מפעיל?`, givens: [{ sym: "k", value: `${k} N/m` }, { sym: "x", value: `${xcm} cm = ${x} m` }], asked: "F (כוח)", askedOptions: opts("F (כוח)"), formula: "hooke", formulaOptions: fopts("hooke"), answer: ans, unit: "N", substitution: `F = ${k} · ${x} = ${ans} N`, hints: ["ההתארכות צריכה להיות במטרים.", "חוק הוק: F = k·x"], check: "קפיץ קשיח יותר (k גדול) מפעיל כוח גדול יותר באותה התארכות.", wrong: [{ value: k * xcm, why: "לא המרתם ס״מ למטרים." }, { value: k / x, why: "חילקתם במקום לכפול." }] };
    }
    case "newton2": {
      const m = pick([2, 4, 5, 10, 20, 50]), a = pick([2, 3, 4, 0.5, 5]);
      const ans = m * a;
      return { id: uid(), family, topic: "כוחות", text: `עגלה במסה ${m} kg מאיצה בתאוצה של ${a} m/s². מה הכוח השקול שפועל עליה?`, givens: [{ sym: "m", value: `${m} kg` }, { sym: "a", value: `${a} m/s²` }], asked: "F (כוח)", askedOptions: opts("F (כוח)"), formula: "newton2", formulaOptions: fopts("newton2"), answer: ans, unit: "N", substitution: `F = ${m} · ${a} = ${ans} N`, hints: ["יש מסה ויש תאוצה — איזה חוק מקשר ביניהן לכוח?", "F = m·a"], check: "1 N = הכוח שנותן ל-1 kg תאוצה של 1 m/s².", wrong: [{ value: m / a, why: "חילקתם במקום לכפול. F = m·a" }, { value: m * 10, why: "חישבתם משקל (m·g). כאן התאוצה נתונה." }] };
    }
    case "weight": {
      const m = pick([25, 30, 35, 12, 45, 60]);
      const ans = +(m * 10).toFixed(4);
      return { id: uid(), family, topic: "כוחות", text: `מה המשקל של ילד במסה ${m} kg על כדור הארץ? (g = 10 N/kg)`, givens: [{ sym: "m", value: `${m} kg` }, { sym: "g", value: "10 N/kg" }], asked: "W (משקל)", askedOptions: opts("W (משקל)"), formula: "weight", formulaOptions: fopts("weight"), answer: ans, unit: "N", substitution: `W = ${m} · 10 = ${ans} N`, hints: ["משקל ומסה זה לא אותו דבר! משקל הוא כוח.", "W = m·g"], check: `המסה (${m} kg) לא משתנה על הירח — אבל המשקל כן.`, wrong: [{ value: m, why: "נתתם את המסה. משקל הוא כוח, ביחידות N: W = m·g." }, { value: m / 10, why: "חילקתם ב-g במקום לכפול." }] };
    }
    case "conserve": {
      const [h, v] = pick([[5, 10], [20, 20], [45, 30], [1.25, 5], [0.8, 4], [3.2, 8]] as const);
      return { id: uid(), family, topic: "אנרגיה", text: `כדור נופל ממנוחה מגובה ${h} m. מה מהירותו רגע לפני הפגיעה ברצפה? (בלי חיכוך, g = 10 N/kg)`, givens: [{ sym: "h", value: `${h} m` }, { sym: "v₀", value: "0 (ממנוחה)" }, { sym: "g", value: "10 N/kg" }], asked: "v (מהירות)", askedOptions: opts("v (מהירות)"), formula: "conserve", formulaOptions: fopts("conserve"), answer: v, unit: "m/s", substitution: `m·10·${h} = ½·m·v² ← v² = 2·10·${h} = ${2 * 10 * h} ← v = ${v} m/s`, hints: ["אין חיכוך — אז האנרגיה נשמרת. איזו אנרגיה יש למעלה, ולאיזו היא הופכת?", "Ep למעלה = Ek למטה. המסה מצטמצמת!"], check: "המסה לא משפיעה על המהירות — כל הגופים נופלים באותה מהירות (בלי אוויר).", wrong: [{ value: 2 * 10 * h, why: "זה v², שכחתם להוציא שורש." }, { value: 10 * h, why: "שכחתם את ה-2 (מ-½ בצד השני) ואת השורש." }] };
    }
  }
}

export const PHYS_FAMILIES: FormulaKey[] = ["ek", "ep", "ee", "hooke", "newton2", "weight", "conserve"];
export function makePhysProblem(family?: FormulaKey): PhysProblem {
  const p = make(family ?? pick(PHYS_FAMILIES));
  // Drop "typical mistakes" that happen to equal the right answer (e.g. m/a when a = 1).
  return { ...p, wrong: p.wrong.filter((w) => Math.abs(w.value - p.answer) > 1e-6) };
}

/** Visual trainer: forces on a box, and energy bars of a falling ball. */
export type ForceScene = { id: string; kind: "forces"; right: number[]; left: number[]; up?: number; down?: number; net: number; dir: "right" | "left" | "none" };
export type EnergyScene = { id: string; kind: "energy"; m: number; H: number; h: number; total: number; ep: number; ek: number };
export type Scene = ForceScene | EnergyScene;

export function makeScene(kind?: Scene["kind"]): Scene {
  if ((kind ?? pick(["forces", "forces", "energy"] as const)) === "energy") {
    const m = pick([1, 2, 4]), H = pick([10, 20, 5]), h = pick([0, 0.25, 0.5, 0.75].map((f) => f * H).filter((x) => x !== H));
    const total = m * 10 * H, ep = m * 10 * h;
    return { id: uid(), kind: "energy", m, H, h, total, ep, ek: total - ep };
  }
  const nR = rnd(1, 2), nL = rnd(0, 2);
  const right = Array.from({ length: nR }, () => pick([2, 3, 4, 5, 6, 8, 10]));
  const left = Array.from({ length: nL }, () => pick([2, 3, 4, 5, 6, 8, 10]));
  const r = right.reduce((a, b) => a + b, 0), l = left.reduce((a, b) => a + b, 0);
  const w = pick([20, 30, 50]);
  return { id: uid(), kind: "forces", right, left, up: w, down: w, net: Math.abs(r - l), dir: r > l ? "right" : r < l ? "left" : "none" };
}
