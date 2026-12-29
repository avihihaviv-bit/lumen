import english from "./english.json";
import tanakh from "./tanakh.json";
import hebrew from "./hebrew.json";
import physics from "./physics.json";
import math from "./math.json";
import type { Lesson } from "./types";

export const BUILTIN_LESSONS = [...(english as { lessons: Lesson[] }).lessons, ...(tanakh as { lessons: Lesson[] }).lessons, ...(hebrew as { lessons: Lesson[] }).lessons, ...(physics as { lessons: Lesson[] }).lessons, ...(math as { lessons: Lesson[] }).lessons];
export const builtinLesson = (id: string) => BUILTIN_LESSONS.find((l) => l.id === id) ?? null;

/** Lesson cards on the English page; titles match the seeded English topics. */
export const ENGLISH_LESSONS = [
  { id: "english-v3", title: "V3 · הצורה השלישית", desc: "Past Participle, פעלים לא רגילים לפי משפחות" },
  { id: "simple-tenses", title: "זמני Simple", desc: "Present · Past · Future Simple" },
  { id: "conditionals", title: "Conditionals 0 · 1 · 2", desc: "משפטי תנאי: מתי ואיך" },
  { id: "argumentative-essay", title: "כתיבה טיעונית", desc: "מבנה, thesis, PEEL ומילות קישור" },
];

/** Lesson cards on the Tanakh page (built from the student's worksheets). */
export const TANAKH_LESSONS = [{ id: "kayin-hevel", title: "קין והבל", desc: "בראשית ד, א–טז · לפי דף העבודה" }];

/** Lesson cards on the לשון (Hebrew language) page. */
export const HEBREW_LESSONS = [{ id: "milot-kishur", title: "מילות קישור", desc: "סיבה, תוצאה, תכלית, ניגוד, ויתור, תנאי ועוד" }];

/** Lesson cards on the physics page (grade 8). */
export const PHYSICS_LESSONS = [
  { id: "physics-forces", title: "כוחות", desc: "משקל, כוח שקול, חוקי ניוטון, קפיצים (חוק הוק)" },
  { id: "physics-energy", title: "אנרגיה", desc: "תנועה, גובה, אלסטית, המרות ושימור אנרגיה" },
];

/** Lesson cards on the math page (grade 8, gifted class). */
export const MATH_LESSONS = [
  { id: "algebra-formulas", title: "נוסחאות הכפל המקוצר", desc: "פתיחה, פירוק לגורמים וחישוב בלי מחשבון" },
  { id: "algebra-quadratic", title: "משוואות ריבועיות", desc: "נוסחת השורשים, דיסקרימיננטה, וייטה והצבה" },
  { id: "algebra-fractions", title: "משוואות עם שברים", desc: "תחום הגדרה, מכנה משותף ופתרונות שנפסלים" },
  { id: "algebra-radical", title: "משוואות אי-רציונליות", desc: "משוואות עם שורש, בדיקה ופתרון זר" },
  { id: "algebra-parameters", title: "משוואות עם פרמטרים", desc: "חלוקה למקרים וכמה פתרונות יש" },
  { id: "algebra-review", title: "חזרה לפני המבחן", desc: "דף נוסחאות, תרגול מעורב ומבחן מסכם" },
];

/** Adds whether a built-in lesson has a test ("<id>-test") and a practice sheet ("<id>-practice"). */
export const withTests = <T extends { id: string }>(list: T[]) => list.map((x) => ({ ...x, hasTest: !!builtinLesson(`${x.id}-test`), hasPractice: !!builtinLesson(`${x.id}-practice`) }));
