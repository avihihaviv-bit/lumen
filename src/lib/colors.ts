export const SUBJECT_COLORS: Record<string, string> = {
  indigo: "#6366f1",
  violet: "#8b5cf6",
  pink: "#ec4899",
  red: "#ef4444",
  orange: "#f97316",
  amber: "#f59e0b",
  green: "#22c55e",
  teal: "#14b8a6",
  cyan: "#06b6d4",
  blue: "#3b82f6",
};
export const colorOf = (c: string | null | undefined) => SUBJECT_COLORS[c ?? ""] ?? SUBJECT_COLORS.indigo;
export const COLOR_KEYS = Object.keys(SUBJECT_COLORS);
