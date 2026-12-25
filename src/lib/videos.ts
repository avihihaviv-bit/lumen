/**
 * Short teaching videos for the Scroll to Learn feed.
 * Every entry was checked against YouTube's oEmbed endpoint on 2026-12-25 (title and channel as shown there).
 * Add a video only after checking it the same way; never add a guessed id.
 */
export type ShortVideo = { id: string; title: string; channel: string; length?: string; subject: "physics" | "english" | "math"; topic: string; about: string };

export const SHORT_VIDEOS: ShortVideo[] = [
  // Physics · forces
  { id: "Q0T2zjmvvA0", subject: "physics", topic: "כוחות", length: "6:06", channel: "Khan Academy", title: "Newton's first law | Middle school physics", about: "החוק הראשון של ניוטון: למה גוף ממשיך לנוע (או לעמוד) כשהכוח השקול הוא אפס." },
  { id: "2nUuvm5H12Q", subject: "physics", topic: "כוחות", length: "5:34", channel: "FuseSchool", title: "Newton's First Law", about: "התמדה וכוח שקול — עם דוגמאות מהחיים." },
  { id: "0efXaBr_JcU", subject: "physics", topic: "כוחות", length: "4:47", channel: "FuseSchool", title: "Newton's Second Law", about: "F = m·a: איך כוח, מסה ותאוצה קשורים." },
  { id: "eU3ULRgS8Vk", subject: "physics", topic: "כוחות", length: "4:48", channel: "FuseSchool", title: "Newton's Third Law", about: "פעולה ותגובה — זוגות כוחות שפועלים על גופים שונים." },
  { id: "YyJSlcIbd-s", subject: "physics", topic: "כוחות", length: "2:35", channel: "FuseSchool", title: "Balanced & Unbalanced Forces", about: "כוחות מאוזנים ולא מאוזנים, וחישוב הכוח השקול." },
  { id: "ZG2XJut8TeU", subject: "physics", topic: "כוח אלסטי", length: "5:18", channel: "FuseSchool", title: "Springs", about: "קפיצים, התארכות וחוק הוק (F = k·x)." },
  { id: "0ewWkfBA3vw", subject: "physics", topic: "כוחות", length: "5:23", channel: "FuseSchool", title: "Gravity & Free Fall", about: "כוח הכובד ונפילה חופשית." },
  // Physics · energy
  { id: "QFDVhfYu8HU", subject: "physics", topic: "אנרגיה", length: "4:06", channel: "Khan Academy", title: "Kinetic energy | Middle school physics", about: "אנרגיית תנועה — ממה היא תלויה (מסה ומהירות)." },
  { id: "oGzwVYPxKjg", subject: "physics", topic: "אנרגיה", length: "3:44", channel: "Khan Academy", title: "Potential energy | Middle school physics", about: "אנרגיה אגורה: גובה, קפיץ ועוד." },
  { id: "3FIFHRrut2s", subject: "physics", topic: "אנרגיה", length: "5:28", channel: "Khan Academy", title: "Calculating kinetic energy", about: "חישוב אנרגיה קינטית: Ek = ½·m·v² צעד אחר צעד." },
  { id: "VafUJehX48w", subject: "physics", topic: "אנרגיה", length: "4:33", channel: "Khan Academy", title: "Calculating gravitational potential energy", about: "חישוב אנרגיית גובה: Ep = m·g·h." },
  { id: "Um04eHOqGlM", subject: "physics", topic: "אנרגיה", length: "3:33", channel: "FuseSchool", title: "Conservation Of Energy", about: "שימור אנרגיה: אנרגיה לא נעלמת, היא עוברת מצורה לצורה." },
  // English
  { id: "8_nhtAwI0dA", subject: "english", topic: "Present Perfect", channel: "BBC Learning English", title: "The present perfect with 'just', 'already' and 'yet'", about: "Present Perfect עם just, already ו-yet." },
  { id: "o-GWYDA4IQY", subject: "english", topic: "Present Perfect", channel: "BBC Learning English", title: "Present perfect with 'ever' and 'never'", about: "Have you ever...? — Present Perfect עם ever ו-never." },
  { id: "sSZcAh42qtI", subject: "english", topic: "Present Perfect", channel: "BBC Learning English", title: "Present perfect with 'for' and 'since'", about: "מתי for ומתי since." },
  { id: "PgsG98vByiw", subject: "english", topic: "Past Simple", length: "6:12", channel: "BBC Learning English", title: "The past simple tense", about: "Past Simple: מתי משתמשים ואיך בונים." },
  { id: "nUJq4FN-G_A", subject: "english", topic: "V3 / פעלים חריגים", length: "2:46", channel: "BBC Learning English", title: "Stop Saying... Irregular verbs", about: "טעויות נפוצות בפעלים חריגים." },
  { id: "VY5nh_-1phQ", subject: "english", topic: "Present Perfect", length: "3:57", channel: "BBC Learning English", title: "'I've done' or 'I did'?", about: "Present Perfect מול Past Simple — ההבדל." },
  { id: "fyqR1yb09CQ", subject: "english", topic: "Conditionals", length: "2:44", channel: "BBC Learning English", title: "What is a conditional?", about: "מה זה משפט תנאי באנגלית." },
  { id: "RGmKMInQZG8", subject: "english", topic: "Conditionals", length: "3:23", channel: "BBC Learning English", title: "The zero conditional", about: "Zero conditional: עובדות ודברים שתמיד קורים." },
  { id: "kpDaqFQ1YCM", subject: "english", topic: "Conditionals", length: "2:49", channel: "BBC Learning English", title: "The first conditional", about: "First conditional: תנאי אפשרי בעתיד." },
  { id: "0bHeJbPkAHA", subject: "english", topic: "Conditionals", length: "3:06", channel: "BBC Learning English", title: "The second conditional", about: "Second conditional: מצב דמיוני." },
  // Math & thinking
  { id: "aQxCnmhqZko", subject: "math", topic: "חשיבה מתמטית", length: "3:58", channel: "Numberphile", title: "Magic Square Party Trick", about: "טריק של ריבוע קסם — ולמה הוא עובד." },
  { id: "c18GjbnZXMw", subject: "math", topic: "חידה", length: "3:50", channel: "TED-Ed", title: "Can you solve the locker riddle?", about: "חידת הלוקרים — עצרו את הסרטון ונסו לפתור לבד." },
  { id: "7Vd1dTBVbFg", subject: "math", topic: "חידה", length: "4:08", channel: "TED-Ed", title: "Can you solve the passcode riddle?", about: "חידת הקוד הסודי — חשיבה לוגית." },
];
