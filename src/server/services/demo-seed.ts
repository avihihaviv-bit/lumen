import "server-only";
import { db } from "@/db";
import { exams, flashcards, studySessions, subjects, tasks, timetableSlots, topicMastery, topics } from "@/db/schema";
import { addDaysISO, localDateISO } from "@/lib/dates";

/** Example data for guest accounts, clearly fictional, so the app isn't empty on first look. */
export async function seedGuest(userId: string, tz: string) {
  const today = localDateISO(new Date(), tz);
  const [math, eng, hist] = await db
    .insert(subjects)
    .values([
      { userId, name: "מתמטיקה", kind: "math", color: "indigo", difficulty: 4 },
      { userId, name: "אנגלית", kind: "english", color: "teal", difficulty: 2 },
      { userId, name: "היסטוריה", kind: "history", color: "amber", difficulty: 3 },
    ])
    .returning();
  const tps = await db
    .insert(topics)
    .values([
      { userId, subjectId: math.id, name: "משוואות ריבועיות", position: 0, difficulty: 4 },
      { userId, subjectId: math.id, name: "פונקציות", position: 1 },
      { userId, subjectId: math.id, name: "הסתברות", position: 2 },
      { userId, subjectId: eng.id, name: "אוצר מילים", position: 0, difficulty: 2 },
      { userId, subjectId: eng.id, name: "הבנת הנקרא", position: 1 },
      { userId, subjectId: hist.id, name: "המהפכה הצרפתית", position: 0 },
    ])
    .returning();
  const t = (n: string) => tps.find((x) => x.name === n)!;
  const day = 864e5;
  // Example progress so mastery, plan and analytics have something to show.
  const mastery: [string, number, string, number, number][] = [
    ["משוואות ריבועיות", 38, "recall", 6, 3],
    ["פונקציות", 72, "apply", 9, 1],
    ["אוצר מילים", 81, "understand", 12, 2],
    ["המהפכה הצרפתית", 55, "understand", 5, 6],
  ];
  await db.insert(topicMastery).values(
    mastery.map(([name, u, level, attempts, daysAgo]) => ({
      topicId: t(name).id,
      userId,
      understanding: u,
      attempts,
      correct: Math.round((attempts * u) / 100),
      recentAccuracy: u / 100,
      stabilityDays: 3,
      level,
      lastReviewedAt: new Date(Date.now() - daysAgo * day),
      lastSuccessAt: new Date(Date.now() - daysAgo * day),
      failStreak: name === "משוואות ריבועיות" ? 2 : 0,
    })),
  );
  await db.insert(exams).values([
    { userId, subjectId: math.id, title: "מבחן במשוואות ריבועיות", date: addDaysISO(today, 5), topicIds: [t("משוואות ריבועיות").id, t("פונקציות").id], targetScore: 90 },
    { userId, subjectId: hist.id, title: "בוחן בהיסטוריה", date: addDaysISO(today, 12) },
  ]);
  await db.insert(tasks).values([
    { userId, title: "דף עבודה בפונקציות", kind: "homework", subjectId: math.id, dueDate: addDaysISO(today, 1), size: "medium", estimatedMinutes: 30 },
    { userId, title: "חיבור באנגלית: My dream job", kind: "homework", subjectId: eng.id, dueDate: addDaysISO(today, 3), size: "big", estimatedMinutes: 45 },
  ]);
  await db.insert(timetableSlots).values([
    { userId, dayOfWeek: 0, startTime: "08:00", endTime: "09:30", title: "מתמטיקה", subjectId: math.id },
    { userId, dayOfWeek: 1, startTime: "10:00", endTime: "11:30", title: "אנגלית", subjectId: eng.id },
    { userId, dayOfWeek: 3, startTime: "08:00", endTime: "09:30", title: "היסטוריה", subjectId: hist.id },
  ]);
  const cards: [string, string, string][] = [
    ["מהי נוסחת השורשים?", "x = (−b ± √(b²−4ac)) / 2a", "משוואות ריבועיות"],
    ["מה מסמנת הדיסקרימיננטה b²−4ac?", "את מספר הפתרונות: חיובית — 2, אפס — 1, שלילית — אין", "משוואות ריבועיות"],
    ["מה הקודקוד של y = (x−3)² + 1?", "(3, 1)", "פונקציות"],
    ["Ubiquitous", "נפוץ מאוד, נמצא בכל מקום", "אוצר מילים"],
    ["Reluctant", "מסרב, לא רוצה", "אוצר מילים"],
    ["Thorough", "יסודי", "אוצר מילים"],
    ["מתי פרצה המהפכה הצרפתית?", "1789", "המהפכה הצרפתית"],
    ["מה היה 'המעמד השלישי'?", "רוב העם — כל מי שלא היה אציל או איש דת", "המהפכה הצרפתית"],
  ];
  await db.insert(flashcards).values(cards.map(([front, back, n]) => ({ userId, front, back, topicId: t(n).id, subjectId: t(n).subjectId })));
  const minutes = [25, 40, 0, 30, 55, 20, 35];
  await db.insert(studySessions).values(
    minutes
      .map((m, i) => ({ m, i }))
      .filter((x) => x.m)
      .map(({ m, i }) => ({ userId, subjectId: [math.id, eng.id, hist.id][i % 3], method: ["practice", "spaced_repetition", "blurting"][i % 3], durationMinutes: m, startedAt: new Date(Date.now() - (7 - i) * day) })),
  );
}
