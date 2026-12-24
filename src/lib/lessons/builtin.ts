import english from "./english.json";
import tanakh from "./tanakh.json";
import hebrew from "./hebrew.json";
import physics from "./physics.json";
import type { Lesson } from "./types";

export const BUILTIN_LESSONS = [...(english as { lessons: Lesson[] }).lessons, ...(tanakh as { lessons: Lesson[] }).lessons, ...(hebrew as { lessons: Lesson[] }).lessons, ...(physics as { lessons: Lesson[] }).lessons];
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

/** Adds whether a built-in lesson has a test ("<id>-test"). */
export const withTests = <T extends { id: string }>(list: T[]) => list.map((x) => ({ ...x, hasTest: !!builtinLesson(`${x.id}-test`) }));
