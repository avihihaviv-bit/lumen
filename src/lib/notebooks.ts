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

export const PAGE_MAX = 100_000;

/** Markdown (summaries, notes) → plain notebook text: no #, **, links or tables markup; bullets become •. */
export function markdownToNotebook(md: string): string {
  return md
    .replace(/\r\n/g, "\n")
    .replace(/```[a-z]*\n?/gi, "")
    .replace(/^#{1,6}[ \t]+(.*)$/gm, (_, t: string) => (/[:?!.]$/.test(t.trim()) ? t.trim() : `${t.trim()}:`))
    .replace(/^[ \t]*[-*+][ \t]+/gm, "• ")
    .replace(/^[ \t]*>[ \t]?/gm, "")
    .replace(/^\|?[ \t]*:?-{2,}:?[ \t]*(\|[ \t]*:?-{2,}:?[ \t]*)*\|?[ \t]*\n/gm, "")
    .replace(/^\|(.*)\|[ \t]*$/gm, (_, row: string) => row.split("|").map((c) => c.trim()).join(" · "))
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
