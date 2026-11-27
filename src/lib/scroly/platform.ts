/**
 * Scroly platform abstraction. The web adapter is implemented; native adapters
 * (Android UsageStats / iOS Screen Time) are documented in docs/SCROLY_NATIVE.md
 * and would implement the same interface inside a native companion app.
 */
export type ScrolyCapabilities = {
  /** Can the platform detect that a specific app (e.g. TikTok) is in the foreground? */
  detectForegroundApp: boolean;
  /** Can it measure per-app usage time automatically? */
  measureAppUsage: boolean;
  /** Can it deliver reminders while the app isn't open? */
  backgroundReminders: boolean;
  /** Can it draw over other apps? */
  overlay: boolean;
};

export interface ScrolyPlatformAdapter {
  id: "web" | "android" | "ios";
  capabilities: ScrolyCapabilities;
  notify(title: string, body: string): Promise<boolean>;
}

export const webAdapter: ScrolyPlatformAdapter = {
  id: "web",
  capabilities: { detectForegroundApp: false, measureAppUsage: false, backgroundReminders: false, overlay: false },
  async notify(title, body) {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;
    try {
      new Notification(title, { body, icon: "/icon.svg", tag: "lumen-scroly" });
      return true;
    } catch {
      return false;
    }
  },
};

export function inQuietHours(now: Date, start: string, end: string): boolean {
  const m = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const s = sh * 60 + sm;
  const e = eh * 60 + em;
  return s <= e ? m >= s && m < e : m >= s || m < e;
}

export const MOTIVATION = [
  "2 דקות של למידה עכשיו שוות יותר מ-20 דקות גלילה.",
  "המוח שלך אוהב אתגרים קטנים. בוא נעשה אחד.",
  "כל כרטיסייה שאתה זוכר היום — חוסכת חזרה מחר.",
  "הפסקה קצרה מהמסך, צעד קטן קדימה.",
  "עוד שאלה אחת ותוכל לחזור — מבטיחים.",
];
