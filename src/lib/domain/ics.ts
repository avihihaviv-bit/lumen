/** Minimal iCalendar (.ics) reader for school calendars: all-day and timed events → local dates. */

export type IcsEvent = { summary: string; date: string; description: string };

function unfold(text: string) {
  return text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
}

function unescape(v: string) {
  return v.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();
}

/** YYYY-MM-DD in the given time zone for a DTSTART value. */
function toDate(params: string, value: string, tz: string): string | null {
  const d = value.match(/^(\d{4})(\d{2})(\d{2})/);
  if (!d) return null;
  if (/VALUE=DATE(?!-)/i.test(params) || value.length === 8) return `${d[1]}-${d[2]}-${d[3]}`;
  const t = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!t) return `${d[1]}-${d[2]}-${d[3]}`;
  // Floating or TZID times are already local to the school; only UTC needs converting.
  if (!t[7]) return `${t[1]}-${t[2]}-${t[3]}`;
  const utc = new Date(Date.UTC(+t[1], +t[2] - 1, +t[3], +t[4], +t[5], +t[6]));
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(utc);
}

export function parseIcs(text: string, tz = "Asia/Jerusalem"): IcsEvent[] {
  const out: IcsEvent[] = [];
  let cur: { summary?: string; date?: string | null; description?: string } | null = null;
  // An alarm inside an event has its own DESCRIPTION, which isn't the event's.
  let nested = 0;
  for (const line of unfold(text).split("\n")) {
    if (line === "BEGIN:VEVENT") {
      cur = {};
      nested = 0;
    }
    else if (line === "END:VEVENT") {
      if (cur?.summary && cur.date) out.push({ summary: cur.summary, date: cur.date, description: cur.description ?? "" });
      cur = null;
    } else if (cur && line.startsWith("BEGIN:")) nested++;
    else if (cur && line.startsWith("END:")) nested--;
    else if (cur && !nested) {
      const i = line.indexOf(":");
      if (i < 0) continue;
      const [name, ...params] = line.slice(0, i).split(";");
      const value = line.slice(i + 1);
      if (name === "SUMMARY") cur.summary = unescape(value);
      else if (name === "DESCRIPTION") cur.description = unescape(value).slice(0, 500);
      else if (name === "DTSTART") cur.date = toDate(params.join(";"), value, tz);
    }
  }
  return out;
}

/** Words schools use for tests (Hebrew, English, Arabic). */
export function isExamLike(s: string) {
  return /מבחן|מבחנים|בוחן|בחינ|מבדק|בגרות|מתכונת|הערכה|\b(?:quiz|test|exam|midterm|final)(?:s|zes)?\b|امتحان|اختبار/i.test(s);
}
