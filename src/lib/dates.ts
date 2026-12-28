/** Date helpers. "Local dates" are YYYY-MM-DD strings in the user's timezone. */

export function localDateISO(d: Date = new Date(), tz = "Asia/Jerusalem"): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return parts; // en-CA formats as YYYY-MM-DD
}

export function localWeekday(d: Date = new Date(), tz = "Asia/Jerusalem"): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(d);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(name);
}

export function localMinutesNow(d: Date = new Date(), tz = "Asia/Jerusalem"): number {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false })
    .format(d)
    .split(":")
    .map(Number);
  return (h % 24) * 60 + m;
}

export function addDaysISO(iso: string, days: number): string {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Whole days from a to b (b - a) for YYYY-MM-DD strings. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);
}

export function weekdayOfISO(iso: string): number {
  return new Date(iso + "T12:00:00Z").getUTCDay();
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}

export function formatDateHe(iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }, locale = "he-IL") {
  return new Intl.DateTimeFormat(locale, { ...opts, timeZone: "UTC" }).format(new Date(iso + "T12:00:00Z"));
}

export function formatMinutes(min: number): string {
  const total = Math.max(0, Math.round(min));
  if (total < 60) return `${total} דק׳`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} ש׳ ${m} דק׳` : `${h} ש׳`;
}

export function relativeDaysHe(days: number): string {
  if (days === 0) return "היום";
  if (days === 1) return "מחר";
  if (days === 2) return "מחרתיים";
  if (days === -1) return "אתמול";
  if (days === -2) return "שלשום";
  if (days < 0) return `לפני ${-days} ימים`;
  return `בעוד ${days} ימים`;
}
