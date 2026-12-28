export type AIErrorCode =
  | "not_configured"
  | "auth"
  | "rate_limited"
  | "usage_limit"
  | "timeout"
  | "network"
  | "unavailable"
  | "invalid_response"
  | "refused"
  | "too_large"
  | "model_unavailable"
  | "quota"
  | "no_provider"
  | "failed";

const MESSAGES: Record<AIErrorCode, string> = {
  not_configured:
    "עדיין לא הוגדר מפתח AI. הוסיפו מפתח בעמוד מפתחות AI שבתפריט (למשל מפתח חינמי של Gemini). שאר המערכת פועלת כרגיל.",
  auth: "מפתח ה-API של ספק ה-AI אינו תקין. בדקו את המפתח בעמוד מפתחות AI שבתפריט.",
  rate_limited: "כל מפתחות ה-AI המתאימים הגיעו למגבלה או עמוסים כרגע. נסו שוב בעוד כמה דקות, או הוסיפו מפתח של ספק נוסף בעמוד מפתחות AI.",
  usage_limit: "הגעתם למכסת בקשות ה-AI היומית. היא תתאפס מחר.",
  timeout: "הבקשה ל-AI ארכה יותר מדי זמן. נסו שוב.",
  network: "לא ניתן להתחבר לשירות ה-AI. בדקו את החיבור ונסו שוב.",
  unavailable: "שירות ה-AI אינו זמין כרגע. נסו שוב מאוחר יותר.",
  invalid_response: "התקבלה תשובה לא תקינה מה-AI. נסו שוב.",
  refused: "ה-AI סירב לבקשה הזו. נסו לנסח אותה אחרת.",
  too_large: "התוכן ארוך מדי לעיבוד בבקשה אחת. נסו קובץ או טקסט קצר יותר.",
  model_unavailable: "מודל ה-AI אינו זמין כרגע. נסו שוב מאוחר יותר.",
  quota: "מכסת השימוש אצל ספק ה-AI נוצלה. נסו שוב מאוחר יותר.",
  no_provider: "אין כרגע ספק AI זמין שתומך בפעולה הזו (למשל מחקר ברשת או קבצים מצורפים).",
  failed: "בקשת ה-AI נכשלה. נסו שוב.",
};

export class AIError extends Error {
  constructor(
    public code: AIErrorCode,
    detail?: string,
  ) {
    super(detail ?? code);
  }
  get userMessage() {
    return MESSAGES[this.code];
  }
}
