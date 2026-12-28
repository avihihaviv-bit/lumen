/** What the notebook's AI helper can do. Shared by the menu (client) and the route (server). */
export const NB_AI_ACTIONS = {
  explain: { label: "תסביר לי", emoji: "💡", needs: "any", hint: "הסבר פשוט עם דוגמה" },
  improve: { label: "תקן ושפר ניסוח", emoji: "✍️", needs: "any", hint: "כתיב, דקדוק וניסוח — בלי לשנות את המשמעות" },
  simplify: { label: "פשט", emoji: "🧒", needs: "any", hint: "אותו דבר, במילים פשוטות יותר" },
  shorter: { label: "קצר יותר", emoji: "✂️", needs: "any", hint: "רק העיקר" },
  continue: { label: "המשך לכתוב", emoji: "➡️", needs: "any", hint: "עוד פסקה באותו סגנון" },
  summary: { label: "סכם לנקודות", emoji: "📌", needs: "any", hint: "סיכום קצר בנקודות" },
  table: { label: "הפוך לטבלה", emoji: "📊", needs: "any", hint: "מארגן את המידע בטבלה" },
  quiz: { label: "שאלות תרגול", emoji: "📝", needs: "any", hint: "5 שאלות עם תשובות" },
  tips: { label: "דף טיפים למבחן", emoji: "🎯", needs: "any", hint: "מה חשוב לזכור ואיך עונים נכון" },
  mistakes: { label: "טעויות נפוצות", emoji: "⚠️", needs: "any", hint: "ככה לא, ככה כן — ולמה" },
  translate: { label: "תרגם עברית ↔ אנגלית", emoji: "🌍", needs: "any", hint: "" },
  ask: { label: "שאלה משלך", emoji: "💬", needs: "prompt", hint: "" },
} as const;
export type NbAiAction = keyof typeof NB_AI_ACTIONS;
/** Actions whose answer replaces the selection (the rest are added below it). */
export const NB_AI_REPLACES: NbAiAction[] = ["improve", "simplify", "shorter", "translate", "table"];
export const NB_AI_MAX_INPUT = 12_000;

/** One finished exchange in the helper's chat. The first has no `q`: it is the action that opened the chat. */
export type NbAiTurn = { q: string; a: string };
export const NB_AI_MAX_TURNS = 8;
const TURN_MAX = 4000;
const HISTORY_MAX = 12_000;

/** What is sent along with a follow-up: the opening answer and the latest exchanges, within a size the AI can take. */
export function trimTurns(turns: NbAiTurn[]): NbAiTurn[] {
  const cut = turns.map((t) => ({ q: t.q.slice(0, 500), a: t.a.length > TURN_MAX ? `${t.a.slice(0, TURN_MAX - 1)}…` : t.a }));
  if (cut.length < 2) return cut;
  const [first, ...rest] = cut;
  const kept: NbAiTurn[] = [];
  let size = first.a.length;
  for (const t of rest.reverse()) {
    if (kept.length >= NB_AI_MAX_TURNS - 1 || size + t.a.length > HISTORY_MAX) break;
    size += t.a.length;
    kept.unshift(t);
  }
  return [first, ...kept];
}
