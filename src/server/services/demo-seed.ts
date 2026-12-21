import "server-only";
import { db } from "@/db";
import { flashcards, subjects, topics } from "@/db/schema";

/** Starting content for a new user: the English topics they study, with flashcards. No made-up progress. */
export const ENGLISH_TOPICS = ["V3 · הצורה השלישית", "זמני Simple", "Conditionals 0 · 1 · 2", "כתיבה טיעונית"] as const;

export async function seedGuest(userId: string, _tz: string) {
  void _tz;
  const [eng] = await db.insert(subjects).values({ userId, name: "אנגלית", kind: "english", color: "teal", difficulty: 3 }).returning();
  const tps = await db
    .insert(topics)
    .values(ENGLISH_TOPICS.map((name, position) => ({ userId, subjectId: eng.id, name, position })))
    .returning();
  const t = (n: (typeof ENGLISH_TOPICS)[number]) => tps.find((x) => x.name === n)!.id;
  const cards: [string, string, (typeof ENGLISH_TOPICS)[number]][] = [
    ["go → ? → ?", "went → gone", "V3 · הצורה השלישית"],
    ["write → ? → ?", "wrote → written", "V3 · הצורה השלישית"],
    ["swim → ? → ?", "swam → swum", "V3 · הצורה השלישית"],
    ["buy → ? → ?", "bought → bought", "V3 · הצורה השלישית"],
    ["מה בא אחרי have/has?", "V3 — I have seen", "V3 · הצורה השלישית"],
    ["Present Simple — שאלה עם she", "Does she play?", "זמני Simple"],
    ["Past Simple — שלילה", "I didn't play (did + V1)", "זמני Simple"],
    ["Future Simple — חיוב", "I will play", "זמני Simple"],
    ["Zero Conditional", "If + Present, Present — עובדות", "Conditionals 0 · 1 · 2"],
    ["First Conditional", "If + Present, will + V1 — אפשרי", "Conditionals 0 · 1 · 2"],
    ["Second Conditional", "If + Past, would + V1 — דמיוני", "Conditionals 0 · 1 · 2"],
    ["PEEL", "Point · Explain · Example · Link", "כתיבה טיעונית"],
    ["מילת קישור לניגוד", "However / On the other hand", "כתיבה טיעונית"],
    ["מה כותבים בסיכום?", "את הטענה במילים חדשות — בלי טיעון חדש", "כתיבה טיעונית"],
  ];
  await db.insert(flashcards).values(cards.map(([front, back, n]) => ({ userId, front, back, topicId: t(n), subjectId: eng.id })));
}
