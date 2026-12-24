/** The usual school subjects (middle and high school in Israel), so a student can pick any of them even before adding it. */
export type SchoolSubject = { name: string; kind: "math" | "english" | "history" | "biology" | "physics" | "chemistry" | "language" | "literature" | "other"; color: string; emoji: string; lang?: string };

export const SCHOOL_SUBJECTS: SchoolSubject[] = [
  { name: "מתמטיקה", kind: "math", color: "indigo", emoji: "📐" },
  { name: "אנגלית", kind: "english", color: "teal", emoji: "🇬🇧", lang: "en-US" },
  { name: "לשון", kind: "language", color: "pink", emoji: "✍️" },
  { name: "ספרות", kind: "literature", color: "violet", emoji: "📚" },
  { name: "תנ״ך", kind: "history", color: "amber", emoji: "📜" },
  { name: "היסטוריה", kind: "history", color: "orange", emoji: "🏛️" },
  { name: "מדעים", kind: "biology", color: "green", emoji: "🔬" },
  { name: "פיזיקה", kind: "physics", color: "blue", emoji: "⚛️" },
  { name: "כימיה", kind: "chemistry", color: "cyan", emoji: "🧪" },
  { name: "ביולוגיה", kind: "biology", color: "green", emoji: "🧬" },
  { name: "גאוגרפיה", kind: "other", color: "teal", emoji: "🌍" },
  { name: "אזרחות", kind: "history", color: "blue", emoji: "⚖️" },
  { name: "ערבית", kind: "language", color: "red", emoji: "🗣️", lang: "ar-IL" },
  { name: "מדעי המחשב", kind: "other", color: "violet", emoji: "💻" },
  { name: "חינוך", kind: "other", color: "pink", emoji: "🤝" },
  { name: "חינוך גופני", kind: "other", color: "red", emoji: "⚽" },
  { name: "אומנות", kind: "other", color: "amber", emoji: "🎨" },
  { name: "מוזיקה", kind: "other", color: "violet", emoji: "🎵" },
];

const norm = (s: string) => s.replace(/["״׳']/g, "").replace(/\s+/g, " ").trim();
export const sameSubject = (a: string, b: string) => norm(a) === norm(b);
export const schoolSubject = (name: string) => SCHOOL_SUBJECTS.find((s) => sameSubject(s.name, name));
/** The speech-recognition language that fits a subject (English lessons are in English…). */
export const lessonLang = (name: string) => schoolSubject(name)?.lang ?? (/english|אנגלית/i.test(name) ? "en-US" : /ערבית/.test(name) ? "ar-IL" : "he-IL");
