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


/** Files a notebook page can hold. Never HTML or SVG (they could run code when opened). */
export const NOTEBOOK_FILE_TYPES: Record<string, { label: string; inline: boolean }> = {
  "image/jpeg": { label: "תמונה", inline: true },
  "image/png": { label: "תמונה", inline: true },
  "image/webp": { label: "תמונה", inline: true },
  "image/gif": { label: "תמונה", inline: true },
  "application/pdf": { label: "PDF", inline: true },
  "text/plain": { label: "טקסט", inline: false },
  "application/msword": { label: "Word", inline: false },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": { label: "Word", inline: false },
  "application/vnd.ms-powerpoint": { label: "PowerPoint", inline: false },
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": { label: "PowerPoint", inline: false },
  "application/vnd.ms-excel": { label: "Excel", inline: false },
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": { label: "Excel", inline: false },
  "audio/mpeg": { label: "שמע", inline: true },
  "audio/mp4": { label: "שמע", inline: true },
  "application/zip": { label: "ZIP", inline: false },
};
/** Under Vercel's 4.5 MB request limit. */
export const NOTEBOOK_FILE_MAX = 4 * 1024 * 1024;
export const NOTEBOOK_QUOTA = 100 * 1024 * 1024;
export const fileUrl = (id: string) => `/notebook-files/${id}`;
export const formatSize = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
/** The type of a file. Some systems give none for a known file, so then the name decides. */
export function notebookFileType(f: { name: string; type: string }) {
  const type = f.type.split(";")[0].trim().toLowerCase();
  if (type && NOTEBOOK_FILE_TYPES[type]) return type;
  if (type && type !== "application/octet-stream" && !/^(text\/|application\/x-zip|audio\/)/.test(type)) return null;
  const ext = f.name.toLowerCase().split(".").pop() ?? "";
  const byExt: Record<string, string> = {
    txt: "text/plain", md: "text/plain", csv: "text/plain", pdf: "application/pdf", zip: "application/zip", mp3: "audio/mpeg", m4a: "audio/mp4", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
    doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  };
  return byExt[ext] ?? null;
}
