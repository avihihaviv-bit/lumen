export const PROJECT_SUBJECTS = [
  { key: "english", name: "אנגלית", color: "sky" },
  { key: "physics", name: "פיזיקה", color: "violet" },
  { key: "math", name: "מתמטיקה", color: "indigo" },
  { key: "other", name: "אחר", color: "slate" },
] as const;
export type ProjectSubject = (typeof PROJECT_SUBJECTS)[number]["key"];

export type Busy = { dayOfWeek: number; startTime: string; endTime: string };
export type PlacedSlot = { subject: ProjectSubject; dayOfWeek: number; startTime: string; endTime: string };

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const toHHMM = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Total minutes per subject across the project's steps. */
export function minutesBySubject(steps: { subject: ProjectSubject; minutes: number }[]) {
  const out = new Map<ProjectSubject, number>();
  for (const s of steps) out.set(s.subject, (out.get(s.subject) ?? 0) + s.minutes);
  return out;
}

/** How many weekly one-hour slots each subject needs to finish by the due date (1–4 per subject). */
export function weeklyHours(totalMinutes: number, daysLeft: number | null) {
  const weeks = daysLeft === null ? 2 : Math.max(1, Math.ceil(daysLeft / 7));
  return Math.min(4, Math.max(1, Math.ceil(totalMinutes / 60 / weeks)));
}

const DAYS = [0, 1, 2, 3, 4]; // Sunday–Thursday
const STARTS = [16, 17, 18, 19, 20].map((h) => h * 60);

/**
 * Places weekly one-hour study slots for each subject in free afternoon/evening time,
 * spreading them over different days and never overlapping existing timetable entries.
 */
export function placeSlots(needs: { subject: ProjectSubject; hours: number }[], busy: Busy[]): PlacedSlot[] {
  const taken = busy.map((b) => ({ d: b.dayOfWeek, s: toMin(b.startTime), e: toMin(b.endTime) }));
  const placed: PlacedSlot[] = [];
  const left = needs.map((n) => ({ ...n }));
  let day = 0;
  for (let round = 0; left.some((n) => n.hours > 0) && round < 40; round++) {
    for (const n of left) {
      if (n.hours <= 0) continue;
      for (let tries = 0; tries < DAYS.length; tries++) {
        const d = DAYS[day % DAYS.length];
        day++;
        if (placed.some((p) => p.dayOfWeek === d && p.subject === n.subject)) continue;
        const start = STARTS.find((s) => !taken.some((t) => t.d === d && s < t.e && s + 60 > t.s));
        if (start === undefined) continue;
        taken.push({ d, s: start, e: start + 60 });
        placed.push({ subject: n.subject, dayOfWeek: d, startTime: toHHMM(start), endTime: toHHMM(start + 60) });
        n.hours--;
        break;
      }
    }
  }
  return placed;
}
