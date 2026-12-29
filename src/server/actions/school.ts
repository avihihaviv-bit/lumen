"use server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { exams, subjects } from "@/db/schema";
import { authedAction, isoDate, optionalUuid, UserFacingError } from "../action";
import { assertSubject } from "../ownership";
import { aiConfigured, getAI, recordUsage } from "../ai";
import { getCurrentUser } from "../auth";
import { uploadSchema, uploadsToParts } from "../uploads";
import { fetchPublicText } from "../safe-fetch";
import { isExamLike, parseIcs } from "@/lib/domain/ics";
import { localDateISO } from "@/lib/dates";

export type ExamCandidate = { title: string; date: string; subjectId: string | null; subjectName: string; notes: string; exists: boolean };

const norm = (s: string) => s.replace(/[\s"'׳״.,:;()\-–]+/g, " ").trim().toLowerCase();

/** Matches a subject name from the school's wording to one of the student's subjects. */
function matchSubject(text: string, mine: { id: string; name: string }[]) {
  const t = norm(text);
  const alias: Record<string, string[]> = {
    מתמטיקה: ["math", "מתמטיקה", "חשבון", "גאומטריה", "אלגברה"],
    אנגלית: ["english", "אנגלית"],
    פיזיקה: ["physics", "פיזיקה"],
    היסטוריה: ["history", "היסטוריה"],
    ביולוגיה: ["biology", "ביולוגיה"],
    כימיה: ["chemistry", "כימיה"],
    ספרות: ["literature", "ספרות"],
    לשון: ["לשון", "hebrew"],
    תנך: ["תנך", "תנ ך", "bible"],
    אזרחות: ["אזרחות", "civics"],
  };
  // The longest name first: "מדעי המחשב" before "מדעים".
  for (const s of [...mine].sort((a, b) => b.name.length - a.name.length)) {
    const n = norm(s.name);
    if (!n) continue;
    if (t.includes(n)) return s;
    const words = alias[n.replace(/ /g, "")] ?? [];
    if (words.some((w) => t.includes(w))) return s;
  }
  return null;
}

async function finish(userId: string, raw: { title: string; date: string; subject?: string; notes?: string }[]): Promise<ExamCandidate[]> {
  const user = await getCurrentUser();
  const today = localDateISO(new Date(), user?.prefs.timezone ?? "Asia/Jerusalem");
  const mine = await db.select({ id: subjects.id, name: subjects.name }).from(subjects).where(eq(subjects.userId, userId));
  const existing = await db.select({ title: exams.title, date: exams.date }).from(exams).where(eq(exams.userId, userId));
  const seen = new Set<string>();
  const out: ExamCandidate[] = [];
  for (const r of raw) {
    // A date that doesn't exist (30 February) would block the whole import.
    if (!isoDate.safeParse(r.date).success || r.date < today) continue;
    const title = r.title.replace(/\s+/g, " ").trim().slice(0, 120);
    if (!title) continue;
    const key = `${norm(title)}|${r.date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const s = matchSubject(`${r.subject ?? ""} ${title}`, mine);
    out.push({
      title,
      date: r.date,
      subjectId: s?.id ?? null,
      subjectName: s?.name ?? r.subject?.trim() ?? "",
      notes: (r.notes ?? "").slice(0, 500),
      exists: existing.some((e) => e.date === r.date && norm(e.title) === norm(title)),
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 60);
}

const Extracted = z.object({ exams: z.array(z.object({ title: z.string(), date: z.string(), subject: z.string().optional(), notes: z.string().optional() })) });

/** Reads upcoming tests from a photo / PDF of the school's test schedule, or from a school calendar link. Saves nothing. */
export const previewSchoolExams = authedAction(
  z.object({ files: z.array(uploadSchema).max(3).default([]), url: z.string().trim().max(1000).default(""), text: z.string().max(20000).default(""), className: z.string().trim().max(30).default("") }),
  async ({ files, url, text, className }, userId) => {
    if (url) {
      const ics = await fetchPublicText(url);
      if (!/BEGIN:VCALENDAR/i.test(ics)) throw new UserFacingError("זה לא נראה כמו קישור ליומן (iCal). חפשו בהגדרות היומן 'כתובת בפורמט iCal'.");
      const events = parseIcs(ics).filter((e) => isExamLike(`${e.summary} ${e.description}`));
      return finish(userId, events.map((e) => ({ title: e.summary, date: e.date, notes: e.description })));
    }
    if (!files.length && text.trim().length < 10) throw new UserFacingError("צרפו תמונה או קובץ של לוח המבחנים, הדביקו אותו, או הוסיפו קישור ליומן");
    if (!(await aiConfigured())) throw new UserFacingError("קריאת לוח מבחנים מתמונה או מקובץ צריכה מפתח AI (עמוד מפתחות AI שבתפריט). קישור ליומן עובד גם בלי.");
    const user = await getCurrentUser();
    const today = localDateISO(new Date(), user?.prefs.timezone ?? "Asia/Jerusalem");
    const ai = await getAI(userId);
    const { data, usage } = await ai.structured({
      system: "אתה קורא לוחות מבחנים של בתי ספר בישראל ומחלץ מהם מבחנים בדיוק כפי שכתוב. לעולם אל תמציא מבחן או תאריך.",
      messages: [
        {
          role: "user",
          content: [
            ...uploadsToParts(files),
            {
              type: "text",
              text: `${text ? `הלוח:\n"""${text.slice(0, 20000)}"""\n\n` : ""}חלץ כל מבחן, בוחן, מבדק, בגרות או מתכונת שמופיע. היום ${today}. תאריך בפורמט YYYY-MM-DD; אם השנה לא כתובה, בחר את המועד הקרוב הבא אחרי היום. title: שם המבחן כפי שכתוב (למשל "מבחן במתמטיקה"); subject: המקצוע; notes: חומר למבחן או כיתה, אם כתוב. אם תאריך לא קריא — דלג על המבחן. אם אין מבחנים, החזר רשימה ריקה.${className ? `\nהתלמיד בכיתה "${className}". אם הלוח מחולק לכיתות או לקבוצות, השאר רק מבחנים של הכיתה הזו או של כל השכבה (למשל "${className.replace(/\d+.*$/, "").trim()}" כולה). אם לא כתוב לאיזו כיתה המבחן — השאר אותו.` : ""}\nהלוח עשוי להיות צילום מסך ממערכת בית ספר (Webtop, משו״ב): התעלם מתפריטים, שמות מורים וכפתורים.`,
            },
          ],
        },
      ],
      schema: Extracted,
      schemaName: "school_exams",
      effort: "low",
    });
    await recordUsage(userId, "school_exams", usage);
    return finish(userId, data.exams);
  },
);

/** Adds the tests the student confirmed. Skips ones already in the calendar. */
export const importExams = authedAction(
  z.object({ items: z.array(z.object({ title: z.string().trim().min(1).max(120), date: isoDate, subjectId: optionalUuid, notes: z.string().max(500).default("") })).min(1, "בחרו לפחות מבחן אחד").max(60) }),
  async ({ items }, userId) => {
    let added = 0;
    for (const it of items) {
      await assertSubject(userId, it.subjectId);
      const [dup] = await db.select({ id: exams.id }).from(exams).where(and(eq(exams.userId, userId), eq(exams.date, it.date), eq(exams.title, it.title))).limit(1);
      if (dup) continue;
      await db.insert(exams).values({ userId, title: it.title, date: it.date, subjectId: it.subjectId ?? null, notes: it.notes });
      added++;
    }
    revalidatePath("/schedule");
    revalidatePath("/dashboard");
    return { added };
  },
);
