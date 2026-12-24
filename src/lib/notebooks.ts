/** Notebook covers: colors, stickers and paper types (shared by the shelf and the editor). */

export const NOTEBOOK_COLORS = {
  indigo: { name: "סגול", from: "#6366f1", to: "#4338ca" },
  violet: { name: "לילך", from: "#8b5cf6", to: "#6d28d9" },
  pink: { name: "ורוד", from: "#ec4899", to: "#be185d" },
  red: { name: "אדום", from: "#ef4444", to: "#b91c1c" },
  orange: { name: "כתום", from: "#f97316", to: "#c2410c" },
  amber: { name: "צהוב", from: "#f59e0b", to: "#b45309" },
  green: { name: "ירוק", from: "#22c55e", to: "#15803d" },
  teal: { name: "טורקיז", from: "#14b8a6", to: "#0f766e" },
  cyan: { name: "תכלת", from: "#06b6d4", to: "#0e7490" },
  blue: { name: "כחול", from: "#3b82f6", to: "#1d4ed8" },
  brown: { name: "חום", from: "#b45309", to: "#78350f" },
  slate: { name: "שחור", from: "#475569", to: "#0f172a" },
} as const;
export type NotebookColor = keyof typeof NOTEBOOK_COLORS;
export const NOTEBOOK_COLOR_KEYS = Object.keys(NOTEBOOK_COLORS) as NotebookColor[];
export const coverOf = (c: string) => NOTEBOOK_COLORS[(c in NOTEBOOK_COLORS ? c : "indigo") as NotebookColor];

export const NOTEBOOK_STICKERS = ["", "📐", "🔢", "🇬🇧", "✍️", "📚", "📜", "🏛️", "🔬", "⚛️", "🧪", "🧬", "🌍", "⚖️", "🗣️", "💻", "🤝", "⚽", "🎨", "🎵", "📖", "💡", "⭐", "🦋", "🚀", "🌈", "🧠", "✏️", "❤️"] as const;

export const PAPERS = {
  lines: { name: "שורות" },
  grid: { name: "משבצות" },
  blank: { name: "חלק" },
} as const;
export type Paper = keyof typeof PAPERS;

/** Page content limit (HTML, drawings included). */
export const PAGE_MAX = 400_000;

