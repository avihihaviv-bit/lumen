/** Practice content for the Smart Study trainers. Written and checked by hand; nothing here is generated at runtime. */

// ───────────── Feynman topics (physics, science, hebrew) ─────────────
export type FeynmanTopic = {
  id: string;
  subject: "physics" | "science" | "hebrew";
  title: string;
  prompt: string;
  /** each key idea counts as covered when any of its terms appears in the explanation */
  ideas: { idea: string; terms: string[] }[];
  /** statements that reveal a misconception, with the correction */
  misconceptions: { terms: string[]; fix: string }[];
  model: string;
};

export const FEYNMAN_TOPICS: FeynmanTopic[] = [
  {
    id: "net-force", subject: "physics", title: "כוח שקול", prompt: "הסבירו מה זה כוח שקול ומה הוא עושה לגוף.",
    ideas: [
      { idea: "כוח שקול הוא הסכום של כל הכוחות שפועלים על הגוף", terms: ["סכום", "חיבור", "כל הכוחות", "ביחד", "מחברים"] },
      { idea: "כוחות בכיוונים מנוגדים מחסירים זה מזה", terms: ["מנוגד", "הפוך", "מחסיר", "מבטל", "מקזז"] },
      { idea: "כוח שקול אפס ← הגוף במנוחה או במהירות קבועה", terms: ["אפס", "מהירות קבועה", "מנוחה", "מאוזנ", "מאוזן", "מתמיד"] },
      { idea: "כוח שקול שונה מאפס ← הגוף מאיץ (המהירות משתנה)", terms: ["מאיץ", "תאוצה", "מהירות משתנה", "מאט", "משנה מהירות"] },
      { idea: "דוגמה מהחיים", terms: ["למשל", "דוגמה", "כמו", "דמיינו"] },
    ],
    misconceptions: [
      { terms: ["צריך כוח כדי לזוז", "בלי כוח הוא נעצר", "כוח כדי להמשיך לנוע"], fix: "גוף לא צריך כוח כדי להמשיך לנוע במהירות קבועה (החוק הראשון). כוח שקול נדרש כדי לשנות מהירות." },
    ],
    model: "כוח שקול הוא \"הכוח הסופי\" שמתקבל כשמחברים את כל הכוחות שפועלים על גוף. כוחות לאותו כיוון מתחברים, וכוחות בכיוונים הפוכים מחסירים זה מזה — כמו משחק משיכת חבל. אם הכוח השקול אפס, הגוף נשאר במנוחה או ממשיך באותה מהירות. אם הוא לא אפס, הגוף מאיץ לכיוון הכוח השקול. למשל: ארגז שדוחפים ימינה ב-10 N וחיכוך מושך שמאלה ב-4 N — הכוח השקול 6 N ימינה, והארגז מאיץ ימינה.",
  },
  {
    id: "kinetic", subject: "physics", title: "אנרגיה קינטית", prompt: "הסבירו מה זו אנרגיה קינטית וממה היא תלויה.",
    ideas: [
      { idea: "אנרגיה שיש לגוף בגלל שהוא נע", terms: ["תנועה", "נע", "זז", "תזוזה"] },
      { idea: "תלויה במסה", terms: ["מסה", "כבד", "kg"] },
      { idea: "תלויה במהירות — בריבוע", terms: ["ריבוע", "פי 4", "פי ארבע", "v²", "v^2"] },
      { idea: "הנוסחה Ek = ½·m·v²", terms: ["½", "1/2", "חצי", "ek"] },
      { idea: "יחידה: ג׳אול (J)", terms: ["ג'אול", "ג׳אול", "ג'ול", "j"] },
    ],
    misconceptions: [{ terms: ["פי 2 מהירות פי 2 אנרגיה", "פי שתיים מהירות פי שתיים"], fix: "המהירות בריבוע: פי 2 מהירות = פי 4 אנרגיה." }],
    model: "אנרגיה קינטית היא האנרגיה שיש לגוף בגלל שהוא זז. היא תלויה במסה ובמהירות: Ek = ½·m·v², ביחידות ג׳אול (J). המהירות בריבוע — לכן אם מהירות הגוף גדלה פי 2, האנרגיה גדלה פי 4. זו הסיבה שתאונה ב-100 קמ״ש הרבה יותר מסוכנת מאשר ב-50 קמ״ש.",
  },
  {
    id: "conservation", subject: "physics", title: "שימור אנרגיה", prompt: "הסבירו מה זה שימור אנרגיה, עם דוגמה של גוף שנופל.",
    ideas: [
      { idea: "אנרגיה לא נוצרת ולא נעלמת", terms: ["לא נעלמת", "לא נוצרת", "נשמרת", "שימור"] },
      { idea: "אנרגיה הופכת מצורה לצורה", terms: ["הופכת", "עוברת", "משתנה", "מתחלפת"] },
      { idea: "בנפילה: אנרגיית גובה הופכת לאנרגיה קינטית", terms: ["גובה", "ep", "פוטנציאלית"] },
      { idea: "האנרגיה הכוללת (Ep + Ek) קבועה כשאין חיכוך", terms: ["כוללת", "סכום", "קבועה", "סך הכל", "מכנית"] },
      { idea: "חיכוך הופך חלק מהאנרגיה לחום", terms: ["חיכוך", "חום", "התנגדות האוויר"] },
    ],
    misconceptions: [{ terms: ["האנרגיה נעלמת", "האנרגיה נגמרת"], fix: "אנרגיה לא נעלמת — כשנראה שהיא \"נגמרת\", היא הפכה לחום או לקול בגלל חיכוך." }],
    model: "חוק שימור האנרגיה אומר שאנרגיה לא נוצרת ולא נעלמת — היא רק עוברת מצורה לצורה. כשכדור נופל, אנרגיית הגובה (Ep = m·g·h) שלו קטנה, ובדיוק באותה כמות האנרגיה הקינטית שלו גדלה. בלי חיכוך הסכום Ep + Ek נשאר קבוע. עם חיכוך, חלק מהאנרגיה הופך לחום — היא לא נעלמת.",
  },
  {
    id: "hooke", subject: "physics", title: "חוק הוק", prompt: "הסבירו את חוק הוק: מה קורה לקפיץ כשמותחים אותו?",
    ideas: [
      { idea: "הכוח של הקפיץ תלוי בהתארכות", terms: ["התארכות", "מתיחה", "נמתח", "x"] },
      { idea: "יחס ישר: פי 2 התארכות = פי 2 כוח", terms: ["יחס ישר", "פי 2", "פי שתיים", "פרופורציונ"] },
      { idea: "F = k·x", terms: ["k·x", "kx", "k*x", "k x", "f = k"] },
      { idea: "k הוא קבוע הקפיץ — כמה הוא קשיח", terms: ["קבוע", "קשיח", "קשיחות", "n/m"] },
      { idea: "הקפיץ מושך חזרה (כוח מחזיר)", terms: ["מחזיר", "חזרה", "נגד", "מושך חזרה"] },
    ],
    misconceptions: [{ terms: ["x הוא האורך של הקפיץ", "האורך הכולל"], fix: "x הוא ההתארכות (כמה הקפיץ התארך), לא האורך הכולל שלו." }],
    model: "חוק הוק אומר שהכוח שקפיץ מפעיל גדל ביחס ישר להתארכות שלו: F = k·x. x הוא ההתארכות (כמה הוא נמתח מאורכו הטבעי, במטרים), ו-k הוא קבוע הקפיץ — כמה הקפיץ קשיח (N/m). אם מותחים פי 2, הכוח גדל פי 2. הקפיץ תמיד מושך חזרה, נגד המתיחה.",
  },
  {
    id: "photosynthesis", subject: "science", title: "פוטוסינתזה", prompt: "הסבירו מה זו פוטוסינתזה: מה נכנס, מה יוצא, איפה ולמה זה חשוב.",
    ideas: [
      { idea: "מתרחשת בצמחים, בכלורופלסטים שבעלים", terms: ["כלורופלסט", "עלה", "עלים", "כלורופיל"] },
      { idea: "דורשת אור", terms: ["אור", "שמש"] },
      { idea: "חומרי המוצא: מים ופחמן דו-חמצני", terms: ["פחמן דו", "co2", "דו-חמצני"] },
      { idea: "התוצרים: גלוקוז (סוכר) וחמצן", terms: ["גלוקוז", "סוכר"] },
      { idea: "החמצן משתחרר לאוויר", terms: ["חמצן", "o2"] },
      { idea: "חשיבות: מקור המזון והחמצן לבעלי חיים", terms: ["מזון", "שרשרת", "נושמים", "אנרגיה לצמח"] },
    ],
    misconceptions: [{ terms: ["צמחים לא נושמים", "צמחים נושמים פחמן"], fix: "צמחים גם נושמים (נשימה תאית) כל הזמן — הם צורכים חמצן. בפוטוסינתזה הם משחררים יותר חמצן ממה שהם צורכים." }],
    model: "פוטוסינתזה היא התהליך שבו צמחים מייצרים מזון בעצמם. בכלורופלסטים שבעלים, הכלורופיל קולט אור שמש, והאנרגיה הזאת משמשת להפוך מים ופחמן דו-חמצני לגלוקוז (סוכר) ולחמצן. הגלוקוז הוא המזון של הצמח, והחמצן משתחרר לאוויר. כמעט כל המזון והחמצן שבעלי חיים צריכים מגיע בסוף מהתהליך הזה.",
  },
  {
    id: "respiration", subject: "science", title: "נשימה תאית", prompt: "הסבירו מה זו נשימה תאית ולמה התאים צריכים אותה.",
    ideas: [
      { idea: "מתרחשת בתאים, במיטוכונדריה", terms: ["מיטוכונדר"] },
      { idea: "מפרקת גלוקוז", terms: ["גלוקוז", "סוכר"] },
      { idea: "צורכת חמצן", terms: ["חמצן"] },
      { idea: "משחררת אנרגיה לתא", terms: ["אנרגיה"] },
      { idea: "התוצרים: פחמן דו-חמצני ומים", terms: ["פחמן דו", "co2", "מים"] },
      { idea: "מתרחשת כל הזמן, גם בצמחים", terms: ["כל הזמן", "גם בצמחים", "כל התאים", "כל יצור"] },
    ],
    misconceptions: [{ terms: ["נשימה תאית זה לנשום", "הריאות עושות נשימה תאית"], fix: "נשימה (בריאות) מכניסה חמצן לגוף; נשימה תאית היא תהליך כימי בתוך כל תא שמפיק אנרגיה מגלוקוז." }],
    model: "נשימה תאית היא התהליך שבו כל תא חי מפיק אנרגיה. במיטוכונדריה, הגלוקוז מתפרק בעזרת חמצן, ומשתחררת אנרגיה שהתא משתמש בה לכל פעולותיו. התוצרים הם פחמן דו-חמצני ומים. זה קורה כל הזמן בכל יצור חי — גם בצמחים. היא \"ההפך\" מפוטוסינתזה.",
  },
  {
    id: "water-cycle", subject: "science", title: "מחזור המים", prompt: "הסבירו את מחזור המים בטבע.",
    ideas: [
      { idea: "התאדות: השמש מחממת מים והם הופכים לאדים", terms: ["התאדות", "מתאדים", "אדים", "אידוי"] },
      { idea: "התעבות: האדים מתקררים ויוצרים עננים", terms: ["התעבות", "מתעבים", "עננים", "ענן"] },
      { idea: "משקעים: גשם, שלג או ברד", terms: ["גשם", "משקעים", "שלג", "ברד"] },
      { idea: "זרימה וחלחול: המים חוזרים לים או לאדמה", terms: ["זורמים", "נחל", "חלחול", "מי תהום", "חוזרים לים"] },
      { idea: "השמש היא מקור האנרגיה של המחזור", terms: ["שמש", "חום"] },
    ],
    misconceptions: [{ terms: ["עננים עשויים מאדים", "העננים הם אדי מים"], fix: "אדי מים בלתי נראים. עננים הם טיפות מים זעירות (או גבישי קרח) שנוצרו כשהאדים התקררו והתעבו." }],
    model: "השמש מחממת את המים בים, באגמים ובצמחים, והם מתאדים והופכים לאדי מים. באוויר הגבוה והקר האדים מתעבים לטיפות זעירות שיוצרות עננים. כשהטיפות מתחברות ונעשות כבדות, הן יורדות כמשקעים — גשם, שלג או ברד. המים זורמים בנחלים בחזרה לים או מחלחלים לאדמה למי תהום, והמחזור מתחיל שוב.",
  },
  {
    id: "concession-vs-contrast", subject: "hebrew", title: "ויתור מול ניגוד", prompt: "הסבירו מה ההבדל בין יחס של ויתור לבין יחס של ניגוד, עם מילות קישור ודוגמאות.",
    ideas: [
      { idea: "ויתור: משהו קרה למרות שהיה אמור למנוע אותו (ציפייה שלא התממשה)", terms: ["למרות", "ציפייה", "היה אמור", "בכל זאת", "מנוע"] },
      { idea: "ניגוד: שני דברים שונים זה לצד זה", terms: ["שונים", "הפוך", "השוואה", "מנגד", "לצד"] },
      { idea: "מילות ויתור: אף על פי ש, למרות ש, על אף", terms: ["אף על פי", "על אף", "אף כי", "חרף"] },
      { idea: "מילות ניגוד: אבל, אולם, ואילו, לעומת זאת", terms: ["ואילו", "לעומת זאת", "אולם", "אבל", "אך"] },
      { idea: "מבחן: אם אפשר לנסח מחדש עם \"למרות\" — זה ויתור", terms: ["לנסח", "מבחן", "להחליף", "לבדוק"] },
    ],
    misconceptions: [{ terms: ["אבל זה תמיד ויתור", "ויתור וניגוד זה אותו דבר"], fix: "\"אבל\" יכול לבטא ניגוד וגם ויתור — בודקים לפי המשמעות: האם הייתה ציפייה שלא התממשה?" }],
    model: "ניגוד מציג שני דברים שונים זה לצד זה: \"אני אוהב חורף, ואילו אחותי אוהבת קיץ\" (מילים: אבל, אולם, ואילו, לעומת זאת). ויתור מציג משהו שקרה למרות שהיה אמור למנוע אותו — ציפייה שלא התממשה: \"אף על פי שירד גשם, יצאנו לטיול\" (מילים: אף על פי ש, למרות ש, על אף, אף כי). מבחן: אם אפשר לנסח מחדש עם \"למרות\" — זה ויתור.",
  },
  {
    id: "cause-vs-purpose", subject: "hebrew", title: "סיבה מול תכלית", prompt: "הסבירו מה ההבדל בין סיבה לבין תכלית, עם מילות קישור ודוגמאות.",
    ideas: [
      { idea: "סיבה עונה על \"למה? מה גרם?\"", terms: ["למה", "מה גרם", "גורם"] },
      { idea: "תכלית עונה על \"לשם מה? מה רוצים להשיג?\"", terms: ["לשם מה", "מטרה", "להשיג", "רוצים"] },
      { idea: "סיבה כבר קיימת/קרתה; תכלית היא משהו שרוצים שיקרה בעתיד", terms: ["עתיד", "קרה", "קיים", "כבר"] },
      { idea: "מילות סיבה: כי, מפני ש, בגלל, משום ש", terms: ["כי", "מפני", "בגלל", "משום ש", "היות"] },
      { idea: "מילות תכלית: כדי, על מנת, לשם, בשביל", terms: ["כדי", "על מנת", "לשם", "למען"] },
    ],
    misconceptions: [{ terms: ["כדי זה סיבה"], fix: "\"כדי\" מבטא תכלית (מטרה לעתיד), לא סיבה." }],
    model: "סיבה מסבירה מה גרם למשהו — דבר שכבר קיים או קרה: \"למדתי כי יש מחר מבחן\" (כי, מפני ש, בגלל, משום ש). תכלית מסבירה לשם מה עושים משהו — מטרה שרוצים שתתקיים בעתיד: \"למדתי כדי להצליח במבחן\" (כדי, על מנת, לשם, בשביל).",
  },
];

// ───────────── Active recall passages (science) ─────────────
export type RecallMaterial = { id: string; title: string; text: string; questions: { q: string; accept: string[]; /** How many of `accept` the answer has to mention (1 unless said). */ need?: number; answer: string }[] };
export const RECALL_SCIENCE: RecallMaterial[] = [
  {
    id: "cell", title: "התא ואברוניו",
    text: "התא הוא יחידת החיים הקטנה ביותר. גרעין התא מכיל את החומר התורשתי (DNA) ומנהל את פעולות התא. קרום התא עוטף את התא וקובע אילו חומרים נכנסים ויוצאים. במיטוכונדריה מתרחשת הנשימה התאית, שמפיקה אנרגיה. רק לתאי צמח יש דופן תא, שנותנת להם צורה יציבה, וכלורופלסטים, שבהם מתרחשת הפוטוסינתזה.",
    questions: [
      { q: "איפה נמצא החומר התורשתי (DNA)?", accept: ["גרעין"], answer: "בגרעין התא" },
      { q: "מה תפקיד קרום התא?", accept: ["נכנס", "יוצא", "עוטף", "חומרים"], answer: "עוטף את התא וקובע אילו חומרים נכנסים ויוצאים" },
      { q: "באיזה אברון מתרחשת הנשימה התאית?", accept: ["מיטוכונדר"], answer: "במיטוכונדריה" },
      { q: "אילו שני חלקים יש רק לתאי צמח?", accept: ["דופן", "כלורופלסט"], need: 2, answer: "דופן תא וכלורופלסטים" },
      { q: "מה מתרחש בכלורופלסטים?", accept: ["פוטוסינתזה"], answer: "פוטוסינתזה" },
    ],
  },
  {
    id: "matter", title: "מצבי צבירה",
    text: "לחומר יש שלושה מצבי צבירה עיקריים: מוצק, נוזל וגז. במוצק החלקיקים צפופים ורוטטים במקומם, ולכן יש לו צורה ונפח קבועים. בנוזל החלקיקים קרובים אבל זזים זה ליד זה, ולכן יש לו נפח קבוע אבל הוא מקבל את צורת הכלי. בגז החלקיקים רחוקים ונעים מהר, והוא ממלא את כל הכלי. מעבר ממוצק לנוזל נקרא התכה, ומנוזל לגז — רתיחה או התאדות.",
    questions: [
      { q: "מהם שלושת מצבי הצבירה?", accept: ["מוצק", "נוזל", "גז"], need: 3, answer: "מוצק, נוזל וגז" },
      { q: "למה למוצק יש צורה קבועה?", accept: ["צפופ", "צפוף", "רוטט", "במקומ", "במקום"], answer: "החלקיקים צפופים ורוטטים במקומם" },
      { q: "מה ההבדל בין נוזל לגז מבחינת הנפח?", accept: ["נפח קבוע", "ממלא", "כל הכלי"], answer: "לנוזל נפח קבוע; גז ממלא את כל הכלי" },
      { q: "איך נקרא המעבר ממוצק לנוזל?", accept: ["התכה", "היתוך", "נמס"], answer: "התכה" },
    ],
  },
  {
    id: "food-chain", title: "שרשרת מזון",
    text: "בשרשרת מזון, היצרנים (צמחים) מייצרים מזון בעצמם בפוטוסינתזה. צרכנים ראשוניים (אוכלי צמחים) ניזונים מהיצרנים. צרכנים שניוניים (טורפים) ניזונים מהצרכנים הראשוניים. המפרקים (חיידקים ופטריות) מפרקים יצורים מתים ומחזירים חומרים לאדמה. בכל שלב בשרשרת עוברת רק כעשירית מהאנרגיה לשלב הבא.",
    questions: [
      { q: "מי הם היצרנים בשרשרת מזון?", accept: ["צמח"], answer: "הצמחים" },
      { q: "ממה ניזונים הצרכנים הראשוניים?", accept: ["צמח", "יצרנ", "יצרן"], answer: "מהיצרנים (צמחים)" },
      { q: "מה התפקיד של המפרקים?", accept: ["מפרק", "מת", "מחזיר", "אדמה"], answer: "מפרקים יצורים מתים ומחזירים חומרים לאדמה" },
      { q: "כמה מהאנרגיה עוברת לשלב הבא?", accept: ["עשירית", "10", "עשרה אחוז"], answer: "בערך עשירית (10%)" },
    ],
  },
];

// ───────────── Concept maps (science) ─────────────
export type MapTemplate = { id: string; title: string; nodes: string[]; relations: string[]; edges: { from: string; to: string; label: string }[] };
export const CONCEPT_MAPS: MapTemplate[] = [
  {
    id: "photosynthesis", title: "פוטוסינתזה",
    nodes: ["פוטוסינתזה", "עלה", "כלורופיל", "אור שמש", "מים", "פחמן דו-חמצני", "גלוקוז", "חמצן"],
    relations: ["מתרחשת ב", "מכיל", "קולט", "דורשת", "מייצרת", "משתחרר לאוויר"],
    edges: [
      { from: "פוטוסינתזה", to: "עלה", label: "מתרחשת ב" },
      { from: "עלה", to: "כלורופיל", label: "מכיל" },
      { from: "כלורופיל", to: "אור שמש", label: "קולט" },
      { from: "פוטוסינתזה", to: "מים", label: "דורשת" },
      { from: "פוטוסינתזה", to: "פחמן דו-חמצני", label: "דורשת" },
      { from: "פוטוסינתזה", to: "גלוקוז", label: "מייצרת" },
      { from: "פוטוסינתזה", to: "חמצן", label: "מייצרת" },
    ],
  },
  {
    id: "food-web", title: "שרשרת מזון",
    nodes: ["שמש", "צמחים", "ארנב", "שועל", "פטריות", "אדמה"],
    relations: ["נותנת אנרגיה ל", "נאכלים ע״י", "נאכל ע״י", "מפרקות יצורים מתים ומחזירות חומרים ל"],
    edges: [
      { from: "שמש", to: "צמחים", label: "נותנת אנרגיה ל" },
      { from: "צמחים", to: "ארנב", label: "נאכלים ע״י" },
      { from: "ארנב", to: "שועל", label: "נאכל ע״י" },
      { from: "פטריות", to: "אדמה", label: "מפרקות יצורים מתים ומחזירות חומרים ל" },
    ],
  },
];

// ───────────── English ─────────────
export type Word = { w: string; he: string[]; ex: string; topic: string };
export const EN_WORDS: Word[] = [
  { w: "improve", he: ["לשפר", "להשתפר"], ex: "I want to improve my English.", topic: "Vocabulary" },
  { w: "achieve", he: ["להשיג", "להגשים"], ex: "She achieved her goal.", topic: "Vocabulary" },
  { w: "explain", he: ["להסביר"], ex: "Can you explain this word?", topic: "Vocabulary" },
  { w: "decide", he: ["להחליט"], ex: "We decided to stay home.", topic: "Vocabulary" },
  { w: "suddenly", he: ["פתאום", "לפתע"], ex: "Suddenly, the lights went out.", topic: "Vocabulary" },
  { w: "although", he: ["למרות ש", "אף על פי ש"], ex: "Although it rained, we played.", topic: "Connectives" },
  { w: "therefore", he: ["לכן", "לפיכך"], ex: "It was late; therefore, we left.", topic: "Connectives" },
  { w: "however", he: ["אולם", "אבל", "עם זאת"], ex: "It was cold. However, we went out.", topic: "Connectives" },
  { w: "because", he: ["כי", "בגלל ש", "מפני ש"], ex: "I stayed home because I was sick.", topic: "Connectives" },
  { w: "environment", he: ["סביבה", "איכות הסביבה"], ex: "We must protect the environment.", topic: "Vocabulary" },
  { w: "knowledge", he: ["ידע"], ex: "Knowledge is power.", topic: "Vocabulary" },
  { w: "experience", he: ["ניסיון", "חוויה"], ex: "It was a great experience.", topic: "Vocabulary" },
  { w: "allow", he: ["להרשות", "לאפשר"], ex: "My parents allow me to stay up late.", topic: "Vocabulary" },
  { w: "afraid", he: ["מפחד", "חושש", "פוחד"], ex: "He is afraid of dogs.", topic: "Vocabulary" },
  { w: "borrow", he: ["לשאול", "ללוות"], ex: "Can I borrow your pen?", topic: "Vocabulary" },
  { w: "gone", he: ["V3 של go", "הלך", "נעלם"], ex: "She has gone home.", topic: "V3" },
  { w: "written", he: ["V3 של write", "נכתב", "כתב"], ex: "I have written a letter.", topic: "V3" },
  { w: "taken", he: ["V3 של take", "לקח", "נלקח"], ex: "He has taken my book.", topic: "V3" },
];

export type Grammar = { id: string; topic: string; before: string; after: string; answer: string[]; why: string };
export const EN_GRAMMAR: Grammar[] = [
  { id: "pp1", topic: "Present Perfect", before: "I have never", after: "(see) snow.", answer: ["seen"], why: "Present Perfect = have/has + V3. see → saw → seen." },
  { id: "pp2", topic: "Present Perfect", before: "She has already", after: "(eat) lunch.", answer: ["eaten"], why: "has + V3: eat → ate → eaten." },
  { id: "pp3", topic: "Present Perfect", before: "They", after: "(live) here since 2020.", answer: ["have lived", "'ve lived"], why: "since + נקודת זמן → Present Perfect: have + lived." },
  { id: "ps1", topic: "Past Simple", before: "Yesterday we", after: "(go) to the beach.", answer: ["went"], why: "yesterday → Past Simple. go → went (פועל חריג)." },
  { id: "ps2", topic: "Past Simple", before: "He", after: "(not / like) the movie last night.", answer: ["didn't like", "did not like"], why: "שלילה בעבר: didn't + V1." },
  { id: "c0", topic: "Conditionals", before: "If you heat ice, it", after: "(melt).", answer: ["melts"], why: "Zero conditional (עובדה): If + present, present." },
  { id: "c1", topic: "Conditionals", before: "If it rains tomorrow, we", after: "(stay) home.", answer: ["will stay", "'ll stay"], why: "First conditional: If + present, will + V1." },
  { id: "c2", topic: "Conditionals", before: "If I", after: "(be) a bird, I would fly.", answer: ["were", "was"], why: "Second conditional (דמיוני): If + past, would + V1. (were הוא הצורה המקובלת)." },
  { id: "pr1", topic: "Present Simple", before: "My brother", after: "(play) football every day.", answer: ["plays"], why: "he/she/it ב-Present Simple מקבלים s." },
  { id: "pr2", topic: "Present Simple", before: "", after: "(you / like) pizza? — Yes, I do.", answer: ["do you like", "Do you like"], why: "שאלה ב-Present Simple: Do + subject + V1." },
];

export type Reading = { id: string; title: string; text: string; questions: { q: string; options: string[]; answer: number; why: string }[]; newWords: { w: string; he: string }[] };
export const EN_READINGS: Reading[] = [
  {
    id: "marathon", title: "The Long Run",
    text: "Maya had trained for six months for her first marathon. On the morning of the race, the weather was hot and humid. After thirty kilometers she felt exhausted, and her legs were heavy. She wanted to quit, but she remembered all the early mornings she had spent training. She slowed down, drank some water, and kept going. When she finally crossed the finish line, she was the happiest person in the world. It wasn't her fastest time, but she was proud of herself.",
    questions: [
      { q: "How long did Maya train?", options: ["Six weeks", "Six months", "Thirty days", "One year"], answer: 1, why: "\"Maya had trained for six months\"" },
      { q: "What does \"exhausted\" mean here?", options: ["Very happy", "Very tired", "Very fast", "Very hot"], answer: 1, why: "After 30 km her legs were heavy — she was very tired." },
      { q: "Why didn't Maya quit?", options: ["Her friend helped her", "She remembered her training", "It started to rain", "She was winning"], answer: 1, why: "\"she remembered all the early mornings she had spent training\"" },
      { q: "How did Maya feel at the end?", options: ["Disappointed", "Proud", "Angry", "Bored"], answer: 1, why: "\"she was proud of herself\"" },
    ],
    newWords: [{ w: "exhausted", he: "מותש" }, { w: "humid", he: "לח" }, { w: "quit", he: "לפרוש, לוותר" }, { w: "proud", he: "גאה" }],
  },
  {
    id: "phones", title: "Phones at School",
    text: "Many schools have decided to ban phones during the school day. Supporters say that without phones, students pay more attention in class and talk more with each other during breaks. Some studies show that grades improve when phones are not allowed. However, other people argue that phones can be useful for learning, for example to search for information or to use educational apps. They also say that students need phones to contact their parents in an emergency. The debate continues.",
    questions: [
      { q: "What have many schools decided?", options: ["To give students phones", "To ban phones during the day", "To teach with apps only", "To close early"], answer: 1, why: "\"Many schools have decided to ban phones\"" },
      { q: "According to supporters, what happens without phones?", options: ["Students pay more attention", "Students get bored", "Grades go down", "Breaks are shorter"], answer: 0, why: "\"students pay more attention in class\"" },
      { q: "What word shows the opposite opinion is coming?", options: ["Many", "Also", "However", "Example"], answer: 2, why: "\"However\" introduces a contrast (אולם)." },
      { q: "Why do some people say students need phones?", options: ["To play games", "To contact parents in an emergency", "To take photos", "To listen to music"], answer: 1, why: "\"to contact their parents in an emergency\"" },
    ],
    newWords: [{ w: "ban", he: "לאסור" }, { w: "supporters", he: "תומכים" }, { w: "argue", he: "לטעון" }, { w: "emergency", he: "מקרה חירום" }],
  },
];

// ───────────── Arabic (school Arabic, with Hebrew transliteration) ─────────────
export type ArWord = { ar: string; tr: string; he: string[]; topic: string };
export const AR_WORDS: ArWord[] = [
  { ar: "بَيْت", tr: "בַּיְת", he: ["בית"], topic: "בית ומשפחה" },
  { ar: "مَدْرَسَة", tr: "מַדְרַסַה", he: ["בית ספר"], topic: "בית ספר" },
  { ar: "كِتَاب", tr: "כִּתַאבּ", he: ["ספר"], topic: "בית ספר" },
  { ar: "قَلَم", tr: "קַלַם", he: ["עט", "עיפרון"], topic: "בית ספר" },
  { ar: "طَالِب", tr: "טַאלִבּ", he: ["תלמיד", "סטודנט"], topic: "בית ספר" },
  { ar: "مُعَلِّم", tr: "מֻעַלִּם", he: ["מורה"], topic: "בית ספר" },
  { ar: "وَلَد", tr: "וַלַד", he: ["ילד", "בן"], topic: "בית ומשפחה" },
  { ar: "بِنْت", tr: "בִּנְת", he: ["ילדה", "בת"], topic: "בית ומשפחה" },
  { ar: "صَدِيق", tr: "צַדִיק", he: ["חבר", "ידיד"], topic: "בית ומשפחה" },
  { ar: "بَاب", tr: "בַּאבּ", he: ["דלת", "שער"], topic: "בית ומשפחה" },
  { ar: "مَاء", tr: "מַאא", he: ["מים"], topic: "אוכל" },
  { ar: "خُبْز", tr: "ח'ֻבְּז", he: ["לחם"], topic: "אוכל" },
  { ar: "شَمْس", tr: "שַמְס", he: ["שמש"], topic: "טבע" },
  { ar: "قَمَر", tr: "קַמַר", he: ["ירח"], topic: "טבע" },
  { ar: "يَوْم", tr: "יַוְם", he: ["יום"], topic: "זמן" },
  { ar: "لَيْل", tr: "לַיְל", he: ["לילה"], topic: "זמן" },
  { ar: "كَبِير", tr: "כַּבִּיר", he: ["גדול"], topic: "תארים" },
  { ar: "صَغِير", tr: "צַע'ִיר", he: ["קטן"], topic: "תארים" },
  { ar: "جَمِيل", tr: "גַ'מִיל", he: ["יפה"], topic: "תארים" },
  { ar: "كَتَبَ", tr: "כַּתַבַּ", he: ["כתב"], topic: "פעלים" },
  { ar: "ذَهَبَ", tr: "ד'ַהַבַּ", he: ["הלך"], topic: "פעלים" },
  { ar: "أَكَلَ", tr: "אַכַּלַ", he: ["אכל"], topic: "פעלים" },
  { ar: "شَرِبَ", tr: "שַרִבַּ", he: ["שתה"], topic: "פעלים" },
  { ar: "قَرَأَ", tr: "קַרַאַ", he: ["קרא"], topic: "פעלים" },
  { ar: "دَرَسَ", tr: "דַרַסַ", he: ["למד"], topic: "פעלים" },
  { ar: "جَلَسَ", tr: "גַ'לַסַ", he: ["ישב"], topic: "פעלים" },
];

export type ArSentence = { id: string; he: string; tiles: string[]; accept: string[][]; note: string };
export const AR_SENTENCES: ArSentence[] = [
  { id: "s1", he: "הילד בבית.", tiles: ["الوَلَدُ", "فِي", "البَيْتِ"], accept: [["الوَلَدُ", "فِي", "البَيْتِ"]], note: "משפט שמני: נושא + נשוא (\"בבית\"). אין פועל \"הוא\" בהווה." },
  { id: "s2", he: "התלמיד הלך לבית הספר.", tiles: ["ذَهَبَ", "الطَّالِبُ", "إِلَى", "المَدْرَسَةِ"], accept: [["ذَهَبَ", "الطَّالِبُ", "إِلَى", "المَدْرَسَةِ"], ["الطَّالِبُ", "ذَهَبَ", "إِلَى", "المَدْرَسَةِ"]], note: "משפט פועלי: לרוב הפועל בא ראשון — ذَهَبَ الطَّالِبُ. إِلَى = אל." },
  { id: "s3", he: "השמש גדולה.", tiles: ["الشَّمْسُ", "كَبِيرَةٌ"], accept: [["الشَّمْسُ", "كَبِيرَةٌ"]], note: "שמש היא נקבה בערבית, לכן התואר בנקבה: كَبِيرَة." },
  { id: "s4", he: "הילד שתה את המים.", tiles: ["شَرِبَ", "الوَلَدُ", "المَاءَ"], accept: [["شَرِبَ", "الوَلَدُ", "المَاءَ"], ["الوَلَدُ", "شَرِبَ", "المَاءَ"]], note: "פועל + נושא + מושא: شَرِبَ الوَلَدُ المَاءَ." },
  { id: "s5", he: "המורה כתב על הלוח.", tiles: ["كَتَبَ", "المُعَلِّمُ", "عَلَى", "اللَّوْحِ"], accept: [["كَتَبَ", "المُعَلِّمُ", "عَلَى", "اللَّوْحِ"], ["المُعَلِّمُ", "كَتَبَ", "عَلَى", "اللَّوْحِ"]], note: "عَلَى = על. اللَّوْح = הלוח." },
  { id: "s6", he: "הספר קטן.", tiles: ["الكِتَابُ", "صَغِيرٌ"], accept: [["الكِتَابُ", "صَغِيرٌ"]], note: "משפט שמני: ה + שם (מיודע) ואחריו תואר לא מיודע = משפט שלם." },
  { id: "s7", he: "הילדה קראה ספר.", tiles: ["قَرَأَتِ", "البِنْتُ", "كِتَابًا"], accept: [["قَرَأَتِ", "البِنْتُ", "كِتَابًا"], ["البِنْتُ", "قَرَأَتِ", "كِتَابًا"]], note: "הפועל בנקבה (قَرَأَتْ) כי הנושא נקבה. كِتَابًا = ספר (מושא לא מיודע)." },
];

// ───────────── Hebrew connectives ─────────────
export const HE_CATEGORIES = ["סיבה", "תוצאה", "ניגוד", "ויתור", "תכלית"] as const;
export type HeCategory = (typeof HE_CATEGORIES)[number];
export const HE_CATEGORY_Q: Record<HeCategory, string> = { סיבה: "למה? מה גרם?", תוצאה: "מה קרה בעקבות זה?", ניגוד: "מה שונה / הפוך?", ויתור: "למרות מה? (ציפייה שלא התממשה)", תכלית: "לשם מה? מה המטרה?" };
export const HE_CONNECTIVES: { w: string; cat: HeCategory }[] = [
  { w: "כי", cat: "סיבה" }, { w: "מפני ש", cat: "סיבה" }, { w: "בגלל", cat: "סיבה" }, { w: "משום ש", cat: "סיבה" }, { w: "היות ש", cat: "סיבה" }, { w: "מאחר ש", cat: "סיבה" }, { w: "עקב", cat: "סיבה" },
  { w: "לכן", cat: "תוצאה" }, { w: "לפיכך", cat: "תוצאה" }, { w: "על כן", cat: "תוצאה" }, { w: "משום כך", cat: "תוצאה" }, { w: "כתוצאה מכך", cat: "תוצאה" },
  { w: "אבל", cat: "ניגוד" }, { w: "אולם", cat: "ניגוד" }, { w: "ואילו", cat: "ניגוד" }, { w: "לעומת זאת", cat: "ניגוד" }, { w: "ברם", cat: "ניגוד" },
  { w: "אף על פי ש", cat: "ויתור" }, { w: "למרות ש", cat: "ויתור" }, { w: "על אף", cat: "ויתור" }, { w: "חרף", cat: "ויתור" }, { w: "אף כי", cat: "ויתור" },
  { w: "כדי", cat: "תכלית" }, { w: "על מנת", cat: "תכלית" }, { w: "לשם", cat: "תכלית" }, { w: "למען", cat: "תכלית" }, { w: "בשביל", cat: "תכלית" },
];

export type HeTestQ = { id: string; sentence: string; options: string[]; answer: number; cat: HeCategory; why: string };
export const HE_TEST: HeTestQ[] = [
  { id: "t1", sentence: "___ שהתאמן הרבה, הוא הפסיד במשחק.", options: ["בגלל", "אף על פי", "לכן", "כדי"], answer: 1, cat: "ויתור", why: "האימון היה אמור להביא לניצחון — ציפייה שלא התממשה = ויתור." },
  { id: "t2", sentence: "ירד גשם חזק, ___ המשחק נדחה.", options: ["לכן", "אולם", "כדי", "אף על פי ש"], answer: 0, cat: "תוצאה", why: "דחיית המשחק היא התוצאה של הגשם." },
  { id: "t3", sentence: "היא קמה מוקדם ___ להספיק לאוטובוס.", options: ["כי", "לכן", "כדי", "ואילו"], answer: 2, cat: "תכלית", why: "להספיק לאוטובוס היא המטרה — לשם מה קמה? = תכלית." },
  { id: "t4", sentence: "דני אוהב מתמטיקה, ___ אחיו אוהב ספרות.", options: ["ואילו", "מפני ש", "על מנת", "לפיכך"], answer: 0, cat: "ניגוד", why: "שני דברים שונים זה לצד זה, בלי ציפייה שלא התממשה = ניגוד." },
  { id: "t5", sentence: "לא הלכתי לבית הספר ___ הייתי חולה.", options: ["כדי ש", "מפני ש", "לכן", "אף על פי ש"], answer: 1, cat: "סיבה", why: "המחלה היא מה שגרם — למה לא הלכתי? = סיבה." },
  { id: "t6", sentence: "___ הקור העז, הילדים שיחקו בחוץ.", options: ["בגלל", "על אף", "לשם", "לכן"], answer: 1, cat: "ויתור", why: "הקור היה אמור למנוע את המשחק בחוץ = ויתור." },
  { id: "t7", sentence: "הוא חסך כסף ___ לקנות אופניים.", options: ["על מנת", "משום ש", "ואילו", "חרף"], answer: 0, cat: "תכלית", why: "לקנות אופניים — זו המטרה = תכלית." },
  { id: "t8", sentence: "התלמידים לא הקשיבו, ___ המורה כעסה.", options: ["כדי", "על כן", "אף כי", "לעומת זאת"], answer: 1, cat: "תוצאה", why: "הכעס הוא תוצאה של חוסר ההקשבה." },
  { id: "t9", sentence: "הכביש נחסם ___ תאונה קשה.", options: ["עקב", "כדי", "לכן", "אולם"], answer: 0, cat: "סיבה", why: "התאונה גרמה לחסימה; \"עקב\" + שם עצם = סיבה." },
  { id: "t10", sentence: "המבחן היה קשה, ___ רוב התלמידים הצליחו בו.", options: ["לכן", "כי", "אף על פי כן", "כדי"], answer: 2, cat: "ויתור", why: "מבחן קשה היה אמור להוביל לכישלון — ובכל זאת הצליחו = ויתור." },
  { id: "t11", sentence: "בקיץ חם ויבש, ___ בחורף קר וגשום.", options: ["לפיכך", "ואילו", "בגלל", "על מנת"], answer: 1, cat: "ניגוד", why: "השוואה בין שני דברים שונים = ניגוד." },
  { id: "t12", sentence: "סגרנו את החלון ___ שהרעש לא יפריע.", options: ["כדי", "מאחר", "לכן", "ברם"], answer: 0, cat: "תכלית", why: "\"כדי ש\" — המטרה שרוצים שתתקיים = תכלית." },
];
