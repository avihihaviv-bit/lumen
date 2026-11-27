/**
 * Original SAT-style practice questions written for Lumen.
 * These are NOT official College Board questions. Explanations are in Hebrew.
 * In MCQ items the correct option is written first; options are shuffled
 * deterministically at load time (see `satBank`).
 */
export type SatDomain =
  | "algebra"
  | "advanced_math"
  | "psda"
  | "geometry_trig"
  | "information_ideas"
  | "craft_structure"
  | "expression_ideas"
  | "conventions";

export const SAT_DOMAINS: Record<SatDomain, { section: "math" | "rw"; name: string; he: string; desc: string }> = {
  algebra: { section: "math", name: "Algebra", he: "אלגברה", desc: "משוואות ואי-שוויונות לינאריים, מערכות משוואות, פונקציות לינאריות." },
  advanced_math: { section: "math", name: "Advanced Math", he: "מתמטיקה מתקדמת", desc: "ביטויים שקולים, פונקציות ריבועיות ומעריכיות, משוואות לא לינאריות." },
  psda: { section: "math", name: "Problem Solving & Data Analysis", he: "פתרון בעיות וניתוח נתונים", desc: "יחסים, אחוזים, יחידות, סטטיסטיקה, הסתברות והסקת מסקנות מנתונים." },
  geometry_trig: { section: "math", name: "Geometry & Trigonometry", he: "גאומטריה וטריגונומטריה", desc: "שטח ונפח, משולשים, פיתגורס, מעגלים, יחסים טריגונומטריים." },
  information_ideas: { section: "rw", name: "Information and Ideas", he: "מידע ורעיונות", desc: "הבנת רעיון מרכזי, הסקת מסקנות, שימוש בראיות מטקסט ומנתונים." },
  craft_structure: { section: "rw", name: "Craft and Structure", he: "מבנה ואומנות הכתיבה", desc: "משמעות מילים בהקשר, מטרת משפט, מבנה טקסט." },
  expression_ideas: { section: "rw", name: "Expression of Ideas", he: "הבעת רעיונות", desc: "מילות קישור, סינתזה של מידע לפי מטרה רטורית." },
  conventions: { section: "rw", name: "Standard English Conventions", he: "כללי אנגלית תקנית", desc: "התאמה בין נושא לנשוא, זמנים, פיסוק ומבנה משפט." },
};

type Q = { id: string; domain: SatDomain; type: "mcq" | "numeric"; prompt: string; options?: string[]; answer: string; explanation: string; difficulty: "easy" | "medium" | "hard" };

const RAW: Q[] = [
  // ── Algebra
  { id: "alg1", domain: "algebra", type: "numeric", difficulty: "easy", prompt: "If 3x − 7 = 2x + 5, what is the value of x?", answer: "12", explanation: "מחסירים 2x משני האגפים: x − 7 = 5, ומוסיפים 7: x = 12." },
  { id: "alg2", domain: "algebra", type: "numeric", difficulty: "easy", prompt: "A line in the xy-plane passes through the points (2, 5) and (6, 13). What is the slope of the line?", answer: "2", explanation: "שיפוע = (13 − 5) / (6 − 2) = 8 / 4 = 2." },
  { id: "alg3", domain: "algebra", type: "numeric", difficulty: "medium", prompt: "x + y = 10\nx − y = 4\nIf (x, y) is the solution to the system of equations above, what is the value of x?", answer: "7", explanation: "חיבור המשוואות נותן 2x = 14, ולכן x = 7 (ו-y = 3)." },
  { id: "alg4", domain: "algebra", type: "mcq", difficulty: "easy", prompt: "A gym charges a one-time sign-up fee of $25 plus $15 per month. Which expression represents the total cost, in dollars, for m months?", options: ["15m + 25", "25m + 15", "40m", "15(m + 25)"], answer: "0", explanation: "החלק הקבוע (25) משולם פעם אחת, וה-15 מוכפל במספר החודשים: 15m + 25." },
  { id: "alg5", domain: "algebra", type: "numeric", difficulty: "medium", prompt: "What is the smallest integer value of x that satisfies 2(x − 3) ≥ 10?", answer: "8", explanation: "2x − 6 ≥ 10 ⇒ 2x ≥ 16 ⇒ x ≥ 8. המספר השלם הקטן ביותר הוא 8." },
  // ── Advanced Math
  { id: "adv1", domain: "advanced_math", type: "numeric", difficulty: "medium", prompt: "The function f is defined by f(x) = x² − 5x + 6. What is the sum of the zeros of f?", answer: "5", explanation: "x² − 5x + 6 = (x − 2)(x − 3), והאפסים 2 ו-3; סכומם 5. (בנוסחת וייטה: סכום השורשים = −b/a = 5.)" },
  { id: "adv2", domain: "advanced_math", type: "mcq", difficulty: "easy", prompt: "Which of the following is equivalent to (x + 3)²?", options: ["x² + 6x + 9", "x² + 9", "x² + 3x + 9", "x² + 6x + 6"], answer: "0", explanation: "(a + b)² = a² + 2ab + b², ולכן x² + 2·3·x + 9 = x² + 6x + 9. טעות נפוצה: לשכוח את האיבר האמצעי." },
  { id: "adv3", domain: "advanced_math", type: "numeric", difficulty: "medium", prompt: "If 2^(x + 1) = 32, what is the value of x?", answer: "4", explanation: "32 = 2⁵, לכן x + 1 = 5 ו-x = 4." },
  { id: "adv4", domain: "advanced_math", type: "numeric", difficulty: "easy", prompt: "The function g is defined by g(x) = 3x² − 12. What is the value of g(−2)?", answer: "0", explanation: "g(−2) = 3·(−2)² − 12 = 3·4 − 12 = 0. שימו לב: (−2)² חיובי." },
  { id: "adv5", domain: "advanced_math", type: "numeric", difficulty: "hard", prompt: "y = 2(x − 4)² + 1\nWhat is the minimum value of y for the equation above?", answer: "1", explanation: "בצורת קודקוד y = a(x − h)² + k עם a > 0, הערך המינימלי הוא k = 1 (מתקבל ב-x = 4)." },
  // ── Problem Solving & Data Analysis
  { id: "psda1", domain: "psda", type: "numeric", difficulty: "easy", prompt: "A jacket originally priced at $80 is on sale for 15% off. What is the sale price, in dollars?", answer: "68", explanation: "15% מ-80 הם 12, ולכן 80 − 12 = 68. או: 80 × 0.85 = 68." },
  { id: "psda2", domain: "psda", type: "numeric", difficulty: "medium", prompt: "The mean of the four numbers 4, 8, 10, and x is 9. What is the value of x?", answer: "14", explanation: "סכום ארבעת המספרים = 4 × 9 = 36. 4 + 8 + 10 = 22, ולכן x = 36 − 22 = 14." },
  { id: "psda3", domain: "psda", type: "numeric", difficulty: "easy", prompt: "In a class of 40 students, the ratio of boys to girls is 3 to 5. How many girls are in the class?", answer: "25", explanation: "3 + 5 = 8 חלקים, כל חלק = 40 / 8 = 5 תלמידים. בנות: 5 × 5 = 25." },
  { id: "psda4", domain: "psda", type: "mcq", difficulty: "medium", prompt: "A random sample of 200 students at a high school was surveyed, and 120 of them said they prefer online homework. Which conclusion is best supported by the survey?", options: ["About 60% of the students at the school likely prefer online homework.", "Exactly 120 students at the school prefer online homework.", "About 60% of all high school students in the country prefer online homework.", "Online homework improves students' grades."], answer: "0", explanation: "מדגם אקראי מבית הספר מאפשר להכליל לבית הספר בלבד (120/200 = 60%), לא לכל המדינה, ולא להסיק סיבתיות על ציונים." },
  { id: "psda5", domain: "psda", type: "numeric", difficulty: "easy", prompt: "A car travels 150 miles in 2.5 hours at a constant speed. At this speed, how many miles will the car travel in 4 hours?", answer: "240", explanation: "מהירות = 150 / 2.5 = 60 מייל לשעה. ב-4 שעות: 60 × 4 = 240." },
  // ── Geometry & Trigonometry
  { id: "geo1", domain: "geometry_trig", type: "numeric", difficulty: "easy", prompt: "A right triangle has legs of length 6 and 8. What is the length of the hypotenuse?", answer: "10", explanation: "פיתגורס: 6² + 8² = 36 + 64 = 100, והיתר = √100 = 10." },
  { id: "geo2", domain: "geometry_trig", type: "numeric", difficulty: "easy", prompt: "The area of a circle is 49π square units. What is the radius of the circle?", answer: "7", explanation: "שטח = πr² = 49π ⇒ r² = 49 ⇒ r = 7." },
  { id: "geo3", domain: "geometry_trig", type: "numeric", difficulty: "medium", prompt: "In right triangle ABC, angle C is the right angle and sin(A) = 3/5. What is the value of cos(A)? (Enter a decimal.)", answer: "0.8", explanation: "sin A = נגדי/יתר = 3/5. הצלע השלישית לפי פיתגורס היא 4, ולכן cos A = ליד/יתר = 4/5 = 0.8." },
  { id: "geo4", domain: "geometry_trig", type: "numeric", difficulty: "easy", prompt: "Two angles of a triangle measure 50° and 65°. What is the measure, in degrees, of the third angle?", answer: "65", explanation: "סכום הזוויות במשולש הוא 180°: 180 − 50 − 65 = 65." },
  { id: "geo5", domain: "geometry_trig", type: "numeric", difficulty: "medium", prompt: "A rectangle has a length of 12 and a width of 5. What is the length of its diagonal?", answer: "13", explanation: "האלכסון יוצר משולש ישר-זווית: √(12² + 5²) = √169 = 13." },
  // ── Information and Ideas
  { id: "ii1", domain: "information_ideas", type: "mcq", difficulty: "medium", prompt: "Researchers studying honeybees found that colonies exposed to a common pesticide gathered 30% less pollen than unexposed colonies, even though the number of foraging trips the bees made was similar.\n\nWhich choice best states the main finding of the research?", options: ["The pesticide reduced the amount of pollen gathered without reducing the number of foraging trips.", "The pesticide reduced the number of foraging trips the bees made.", "Exposed colonies made more foraging trips than unexposed colonies.", "The pesticide had no measurable effect on the colonies."], answer: "0", explanation: "הטקסט אומר שמספר הטיסות היה דומה, אך כמות האבקה ירדה ב-30%. רק תשובה זו משקפת את שני החלקים." },
  { id: "ii2", domain: "information_ideas", type: "mcq", difficulty: "easy", prompt: "Although the novel was dismissed by critics when it was first published in 1851, its reputation grew steadily during the twentieth century, and it is now widely regarded as a masterpiece.\n\nWhich choice is best supported by the text?", options: ["Critical opinion of the novel changed significantly over time.", "The author revised the novel in the twentieth century.", "Twentieth-century critics had not read the original reviews.", "The novel sold many copies in 1851."], answer: "0", explanation: "הטקסט מתאר מעבר מדחייה (1851) להערכה רבה היום — כלומר דעת המבקרים השתנתה. שאר האפשרויות אינן מופיעות בטקסט." },
  { id: "ii3", domain: "information_ideas", type: "mcq", difficulty: "medium", prompt: "Average height of tomato plants after 6 weeks: 4 hours of light per day — 22 cm; 8 hours — 35 cm; 12 hours — 36 cm.\n\nA student claims that tomato plants given 8 hours of light per day grew taller than plants given 4 hours. Which choice most effectively uses data from the table to support the claim?", options: ["Plants given 8 hours of light averaged 35 cm, compared with 22 cm for plants given 4 hours.", "Plants given 12 hours of light averaged 36 cm.", "Plants given 12 hours of light grew slightly taller than plants given 8 hours.", "All of the plants grew during the 6 weeks."], answer: "0", explanation: "הטענה משווה בין 8 שעות ל-4 שעות, ולכן הראיה הטובה היא השוואה ישירה בין שתי הקבוצות האלה." },
  { id: "ii4", domain: "information_ideas", type: "mcq", difficulty: "hard", prompt: "The city installed protected bike lanes on Main Street in 2019. Over the next two years, bicycle traffic on the street doubled, while car accidents involving cyclists on the street fell by 40%.\n\nWhich conclusion is most reasonably supported by the information?", options: ["The bike lanes may have contributed to safer cycling on Main Street.", "The bike lanes eliminated all accidents involving cyclists.", "The city banned cars from Main Street in 2019.", "Cycling decreased throughout the rest of the city."], answer: "0", explanation: "הנתונים מתאימים לכך שהנתיבים תרמו לבטיחות (\"may have\") — מסקנה זהירה. 'eliminated' מוגזם, ושאר הטענות אינן בטקסט." },
  // ── Craft and Structure
  { id: "cs1", domain: "craft_structure", type: "mcq", difficulty: "easy", prompt: "The scientist's explanation was so lucid that even students with no background in physics could follow it.\n\nAs used in the text, what does the word “lucid” most nearly mean?", options: ["clear", "lengthy", "technical", "uncertain"], answer: "0", explanation: "ההקשר — גם תלמידים בלי רקע הבינו — מראה שההסבר היה ברור (clear)." },
  { id: "cs2", domain: "craft_structure", type: "mcq", difficulty: "medium", prompt: "The committee's decision was not arbitrary; it was based on a careful review of the evidence.\n\nAs used in the text, what does the word “arbitrary” most nearly mean?", options: ["based on chance rather than reason", "final", "popular", "controversial"], answer: "0", explanation: "המשפט מנגיד 'arbitrary' ל'מבוסס על בדיקה זהירה' — כלומר arbitrary = שרירותי, לא מבוסס על נימוק." },
  { id: "cs3", domain: "craft_structure", type: "mcq", difficulty: "medium", prompt: "Many people assume that deserts are nearly lifeless. In fact, the Sonoran Desert is home to more than 2,000 species of plants.\n\nWhich choice best describes the function of the second sentence in the text?", options: ["It challenges a common assumption with a specific example.", "It provides additional support for the common assumption.", "It defines the term “desert.”", "It introduces an unrelated topic."], answer: "0", explanation: "'In fact' מסמן ניגוד להנחה, והמספר 2,000 הוא דוגמה ספציפית שמפריכה אותה." },
  { id: "cs4", domain: "craft_structure", type: "mcq", difficulty: "easy", prompt: "The new software will ______ the application process, reducing the time required from several weeks to just a few days.\n\nWhich choice completes the text with the most logical and precise word?", options: ["streamline", "complicate", "prolong", "obscure"], answer: "0", explanation: "קיצור הזמן מראה שהתהליך הופך ליעיל יותר — streamline. שאר המילים הפוכות במשמעותן." },
  // ── Expression of Ideas
  { id: "ei1", domain: "expression_ideas", type: "mcq", difficulty: "easy", prompt: "The experiment produced promising results. ______ the researchers caution that further testing is needed before any conclusions can be drawn.\n\nWhich choice completes the text with the most logical transition?", options: ["However,", "Therefore,", "For example,", "Similarly,"], answer: "0", explanation: "המשפט השני מסייג את הראשון (תוצאות מבטיחות ↔ צריך זהירות) — יחס ניגוד: However." },
  { id: "ei2", domain: "expression_ideas", type: "mcq", difficulty: "easy", prompt: "Maria practiced the piano for two hours every day for a year. ______ she won first place in the regional competition.\n\nWhich choice completes the text with the most logical transition?", options: ["As a result,", "In contrast,", "Nevertheless,", "For instance,"], answer: "0", explanation: "הזכייה היא תוצאה של האימון — יחס סיבה-תוצאה: As a result." },
  { id: "ei3", domain: "expression_ideas", type: "mcq", difficulty: "medium", prompt: "Penguins are birds that cannot fly. ______ ostriches are also flightless birds.\n\nWhich choice completes the text with the most logical transition?", options: ["Likewise,", "However,", "Consequently,", "Instead,"], answer: "0", explanation: "המשפט השני מציג דוגמה דומה — יחס הוספה/דמיון: Likewise." },
  { id: "ei4", domain: "expression_ideas", type: "mcq", difficulty: "hard", prompt: "While researching a topic, a student has taken the following notes:\n• The Pacific Ocean covers about 63 million square miles.\n• Its area is larger than that of all of Earth's land combined.\n• Its deepest point is the Mariana Trench.\n\nThe student wants to emphasize the size of the Pacific Ocean. Which choice most effectively uses relevant information from the notes to accomplish this goal?", options: ["Covering about 63 million square miles, the Pacific Ocean is larger than all of Earth's land combined.", "The Mariana Trench is the deepest point in the Pacific Ocean.", "The Pacific Ocean is one of Earth's oceans.", "The Pacific Ocean contains the Mariana Trench and covers a large area."], answer: "0", explanation: "המטרה היא להדגיש גודל — האפשרות הראשונה משתמשת בשני הנתונים על גודל ומשווה ליבשה. העומק אינו רלוונטי למטרה." },
  // ── Standard English Conventions
  { id: "sec1", domain: "conventions", type: "mcq", difficulty: "medium", prompt: "The team of scientists ______ presenting its findings at the conference tomorrow.\n\nWhich choice completes the text so that it conforms to the conventions of Standard English?", options: ["is", "are", "were", "have been"], answer: "0", explanation: "הנושא הוא 'The team' (יחיד; ראו גם 'its'), ולכן is. 'of scientists' הוא צירוף מפריד שלא משנה את מספר הנושא." },
  { id: "sec2", domain: "conventions", type: "mcq", difficulty: "easy", prompt: "Each of the students ______ a notebook for the field trip.\n\nWhich choice completes the text so that it conforms to the conventions of Standard English?", options: ["has", "have", "are having", "were having"], answer: "0", explanation: "'Each' הוא יחיד, ולכן הפועל has." },
  { id: "sec3", domain: "conventions", type: "mcq", difficulty: "medium", prompt: "The museum, which opened in 1990______ attracts thousands of visitors each year.\n\nWhich choice completes the text so that it conforms to the conventions of Standard English?", options: [",", ";", "(no punctuation)", ":"], answer: "0", explanation: "פסוקית לא-מגבילה ('which opened in 1990') נפתחת בפסיק ולכן חייבת להיסגר בפסיק." },
  { id: "sec4", domain: "conventions", type: "mcq", difficulty: "hard", prompt: "By the time the storm arrived, the farmers ______ most of their crops.\n\nWhich choice completes the text so that it conforms to the conventions of Standard English?", options: ["had harvested", "harvest", "will harvest", "are harvesting"], answer: "0", explanation: "פעולה שהסתיימה לפני פעולה אחרת בעבר ('By the time… arrived') מחייבת past perfect: had harvested." },
];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Deterministically shuffles MCQ options so the correct answer isn't always first. */
export const satBank = RAW.map((q) => {
  if (q.type !== "mcq" || !q.options) return q;
  const order = q.options.map((_, i) => i).sort((a, b) => (hash(q.id + a) % 997) - (hash(q.id + b) % 997));
  const options = order.map((i) => q.options![i]);
  return { ...q, options, answer: String(order.indexOf(Number(q.answer))) };
});

export type SatQuestion = (typeof satBank)[number];
