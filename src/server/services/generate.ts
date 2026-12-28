import { parseNumber } from "@/lib/domain/grading";
import "server-only";
import { z } from "zod";
import { getAI, recordUsage } from "../ai";
import { TEACHING_PRINCIPLES } from "../ai/context";
import type { AIContentPart } from "../ai/types";

/*
 * Model-facing schemas avoid length/size constraints (not all JSON-schema
 * keywords are supported by constrained decoding); results are validated and
 * clamped after parsing instead.
 */

const CardsSchema = z.object({
  cards: z.array(z.object({ front: z.string(), back: z.string(), difficulty: z.enum(["easy", "medium", "hard"]) })),
});

export type SourceInput = { text?: string; parts?: AIContentPart[] };

function sourceParts(src: SourceInput | undefined): AIContentPart[] {
  const out: AIContentPart[] = [...(src?.parts ?? [])];
  if (src?.text?.trim()) out.push({ type: "text", text: `חומר מקור:\n"""\n${src.text.slice(0, 60000)}\n"""` });
  return out;
}

export async function generateFlashcards(
  userId: string,
  opts: { subject?: string; topic?: string; count: number; language: "he" | "en" | "auto"; source?: SourceInput; focus?: string },
) {
  const ai = await getAI(userId);
  const count = Math.max(1, Math.min(30, opts.count));
  const instruction = `צור ${count} כרטיסיות למידה איכותיות${opts.topic ? ` בנושא "${opts.topic}"` : ""}${opts.subject ? ` במקצוע ${opts.subject}` : ""}.
${opts.focus ? `דגש: ${opts.focus}\n` : ""}כללים:
- כל כרטיסייה בודקת רעיון אחד (עיקרון המידע המינימלי).
- הצד הקדמי הוא שאלה שדורשת שליפה פעילה — לא "מה זה X?" בלבד; שלב גם "למה", "מה ההבדל", "מתי משתמשים".
- הצד האחורי תשובה קצרה ומדויקת (עד 2-3 משפטים), אפשר להוסיף דוגמה קצרה.
- שפה: ${opts.language === "en" ? "English" : opts.language === "he" ? "עברית" : "השפה המתאימה לחומר (אוצר מילים באנגלית — מונח באנגלית ופירוש בעברית)"}.
${opts.source ? "- התבסס אך ורק על חומר המקור המצורף. אל תוסיף עובדות שאינן בו." : "- הקפד על דיוק עובדתי; אל תכלול פרטים שאינך בטוח בהם."}`;
  const { data, usage } = await ai.structured({
    system: `אתה מומחה לבניית כרטיסיות לחזרה מרווחת.\n${TEACHING_PRINCIPLES}`,
    messages: [{ role: "user", content: [...sourceParts(opts.source), { type: "text", text: instruction }] }],
    schema: CardsSchema,
    schemaName: "flashcards",
    effort: "medium",
  });
  await recordUsage(userId, "flashcards", usage);
  return data.cards
    .filter((c) => c.front.trim() && c.back.trim())
    .slice(0, count)
    .map((c) => ({ front: c.front.trim().slice(0, 2000), back: c.back.trim().slice(0, 4000), difficulty: { easy: 1, medium: 2, hard: 3 }[c.difficulty] }));
}

const QuestionsSchema = z.object({
  questions: z.array(
    z.object({
      type: z.enum(["mcq", "tf", "numeric", "open"]),
      prompt: z.string(),
      options: z.array(z.string()),
      answer: z.string(),
      explanation: z.string(),
      difficulty: z.enum(["easy", "medium", "hard", "exam"]),
      cognitiveLevel: z.enum(["recall", "understand", "apply", "transfer"]),
      topicIndex: z.number(),
    }),
  ),
});

export type GeneratedQuestion = {
  type: "mcq" | "tf" | "numeric" | "open";
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
  difficulty: "easy" | "medium" | "hard" | "exam";
  cognitiveLevel: "recall" | "understand" | "apply" | "transfer";
  topicIndex: number;
};

export async function generateQuestions(
  userId: string,
  opts: {
    subject?: string;
    topics: { name: string; understanding?: number; level?: string; mistakes?: string[] }[];
    count: number;
    difficulty: "easy" | "medium" | "hard" | "exam" | "mixed";
    types: ("mcq" | "tf" | "numeric" | "open")[];
    purpose?: string;
    source?: SourceInput;
    style?: string;
  },
): Promise<GeneratedQuestion[]> {
  const ai = await getAI(userId);
  const count = Math.max(1, Math.min(40, opts.count));
  const topicList = opts.topics.length
    ? opts.topics
        .map((t, i) => `${i}. ${t.name}${t.understanding !== undefined ? ` (הבנה ${Math.round(t.understanding)}%, רמה: ${t.level ?? "-"})` : ""}${t.mistakes?.length ? ` — טעויות נפוצות: ${t.mistakes.join(", ")}` : ""}`)
        .join("\n")
    : "0. כללי";
  const instruction = `צור ${count} שאלות תרגול${opts.subject ? ` במקצוע ${opts.subject}` : ""}.
נושאים (השתמש ב-topicIndex לפי המספור):
${topicList}

רמת קושי: ${opts.difficulty === "mixed" ? "מעורבת, מקל לקשה" : opts.difficulty}.
סוגי שאלות מותרים: ${opts.types.join(", ")}.
${opts.purpose ? `מטרה: ${opts.purpose}\n` : ""}${opts.style ? `סגנון: ${opts.style}\n` : ""}
פורמט:
- mcq: בדיוק 4 אפשרויות ב-options; answer = אינדקס התשובה הנכונה (0-3) כמחרוזת. מסיחים סבירים שמבוססים על טעויות נפוצות.
- tf: options ריק; answer = "true" או "false".
- numeric: options ריק; answer = מספר בלבד (ללא יחידות; שבר עשרוני עם נקודה). השאלה תציין יחידות ודיוק נדרש.
- open: options ריק; answer = תשובה לדוגמה מלאה + נקודות מפתח לבדיקה.
- explanation: הסבר מלא של הדרך הנכונה, ולמה המסיחים שגויים.
- cognitiveLevel: recall (שליפה), understand (הסבר/השוואה), apply (יישום בתרגיל מוכר), transfer (בעיה חדשה שלא נראתה). שלב רמות לפי רמת התלמיד — לרמה גבוהה יותר מהרמה הנוכחית שלו.
- כתוב בעברית (אלא אם המקצוע הוא אנגלית/שפה זרה).
- ודא שכל תשובה נכונה מתמטית/עובדתית. חשב בעצמך לפני שאתה כותב את answer.
${opts.source ? "- התבסס על חומר המקור המצורף בלבד." : ""}`;
  const { data, usage } = await ai.structured({
    system: `אתה מורה ומחבר מבחנים מנוסה.\n${TEACHING_PRINCIPLES}`,
    messages: [{ role: "user", content: [...sourceParts(opts.source), { type: "text", text: instruction }] }],
    schema: QuestionsSchema,
    schemaName: "questions",
    // Medium tier with a thinking budget: correct answers, without the slow large model.
    effort: "medium",
  });
  await recordUsage(userId, "questions", usage);
  return data.questions
    .filter((q) => opts.types.includes(q.type) && q.prompt.trim())
    .map((q) => normalizeQuestion(q))
    .filter((q): q is GeneratedQuestion => q !== null)
    .slice(0, count);
}

function normalizeQuestion(q: z.infer<typeof QuestionsSchema>["questions"][number]): GeneratedQuestion | null {
  const base = { ...q, prompt: q.prompt.trim(), explanation: q.explanation.trim(), topicIndex: Math.max(0, Math.floor(q.topicIndex || 0)) };
  if (q.type === "mcq") {
    const opts = q.options.map((o) => o.trim()).filter(Boolean).slice(0, 6);
    let idx = Number(q.answer);
    if (!Number.isInteger(idx)) idx = opts.findIndex((o) => o === q.answer.trim());
    if (opts.length < 2 || idx < 0 || idx >= opts.length) return null;
    return { ...base, options: opts, answer: String(idx) };
  }
  if (q.type === "tf") {
    const a = q.answer.trim().toLowerCase();
    const v = ["true", "נכון", "yes"].includes(a) ? "true" : ["false", "לא נכון", "no"].includes(a) ? "false" : null;
    return v ? { ...base, options: [], answer: v } : null;
  }
  if (q.type === "numeric") {
    // "3,5" is 3.5: dropping the comma made the answer key 35.
    const n = parseNumber(q.answer);
    return n !== null && Number.isFinite(n) ? { ...base, options: [], answer: String(n) } : null;
  }
  return { ...base, options: [] };
}

const GradeSchema = z.object({
  score: z.number(),
  feedback: z.string(),
  mistakeType: z.enum(["none", "knowledge", "misunderstanding", "calculation", "careless", "method", "time", "misread"]),
  misconception: z.string(),
});

/** AI grading for open answers (partial credit + misconception detection). */
export async function gradeOpenAnswer(userId: string, q: { prompt: string; answer: string; explanation: string }, response: string) {
  const ai = await getAI(userId);
  const { data, usage } = await ai.structured({
    system: `אתה בודק מבחנים הוגן ומדויק. תן ציון חלקי 0 עד 1 לפי נקודות המפתח בתשובה לדוגמה. היה מעודד אך כן.\n${TEACHING_PRINCIPLES}`,
    messages: [
      {
        role: "user",
        content: `שאלה: ${q.prompt}\n\nתשובה לדוגמה / נקודות מפתח: ${q.answer}\n\nהסבר: ${q.explanation}\n\nתשובת התלמיד: """${response.slice(0, 6000)}"""\n\nהחזר score (0-1), feedback קצר בעברית (מה טוב, מה חסר, איך לשפר), mistakeType (או none), ו-misconception (תפיסה שגויה שזוהתה, או מחרוזת ריקה).`,
      },
    ],
    schema: GradeSchema,
    schemaName: "grade",
    effort: "medium",
  });
  await recordUsage(userId, "grade", usage);
  return { ...data, score: Math.max(0, Math.min(1, data.score)), mistakeType: data.mistakeType === "none" ? null : data.mistakeType };
}

const MistakeSchema = z.object({
  items: z.array(
    z.object({
      index: z.number(),
      mistakeType: z.enum(["knowledge", "misunderstanding", "calculation", "careless", "method", "time", "misread"]),
      whatWentWrong: z.string(),
      howToAvoid: z.string(),
      similarQuestion: z.string(),
      similarAnswer: z.string(),
    }),
  ),
  summary: z.string(),
  plan: z.array(z.string()),
});

/** Post-exam analysis: classifies each mistake and produces an improvement plan. */
export async function analyzeMistakes(
  userId: string,
  wrong: { index: number; prompt: string; correct: string; response: string; explanation: string; timeSpentSec: number; topic: string }[],
  context: { score: number; avgTimeSec: number; byTopic: string },
) {
  const ai = await getAI(userId);
  const { data, usage } = await ai.structured({
    system: `אתה מאמן למידה שמנתח מבחנים. סווג כל טעות לסוג אחד: knowledge (חוסר ידע), misunderstanding (אי-הבנה של מושג), calculation (טעות חישוב), careless (חוסר תשומת לב), method (שיטה שגויה), time (ניהול זמן), misread (קריאה שגויה של השאלה). התבסס על תשובת התלמיד ועל הזמן שהשקיע. כתוב בעברית.\n${TEACHING_PRINCIPLES}`,
    messages: [
      {
        role: "user",
        content: `ציון: ${Math.round(context.score)}. זמן ממוצע לשאלה: ${Math.round(context.avgTimeSec)} שניות.\nביצועים לפי נושא: ${context.byTopic}\n\nטעויות:\n${wrong
          .map((w) => `#${w.index} [${w.topic}] (${w.timeSpentSec} שנ׳)\nשאלה: ${w.prompt}\nתשובה נכונה: ${w.correct}\nתשובת התלמיד: ${w.response || "(לא נענתה)"}\nהסבר: ${w.explanation}`)
          .join("\n\n")}\n\nלכל טעות: mistakeType, whatWentWrong, howToAvoid, similarQuestion (שאלה דומה חדשה לתרגול) ו-similarAnswer. ואז summary קצר ו-plan של 3-5 צעדים מעשיים לשיפור.`,
      },
    ],
    schema: MistakeSchema,
    schemaName: "mistakes",
    effort: "medium",
  });
  await recordUsage(userId, "analysis", usage);
  return data;
}
