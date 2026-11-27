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
  | "failed";

const MESSAGES: Record<AIErrorCode, string> = {
  not_configured:
    "תכונות ה-AI אינן מוגדרות בשרת (חסר ANTHROPIC_API_KEY). שאר המערכת פועלת כרגיל.",
  auth: "מפתח ה-API של שירות ה-AI אינו תקין. יש לבדוק את ההגדרות בשרת.",
  rate_limited: "שירות ה-AI עמוס כרגע. נסו שוב בעוד דקה.",
  usage_limit: "הגעתם למכסת בקשות ה-AI היומית. היא תתאפס מחר.",
  timeout: "הבקשה ל-AI ארכה יותר מדי זמן. נסו שוב.",
  network: "לא ניתן להתחבר לשירות ה-AI. בדקו את החיבור ונסו שוב.",
  unavailable: "שירות ה-AI אינו זמין כרגע. נסו שוב מאוחר יותר.",
  invalid_response: "התקבלה תשובה לא תקינה מה-AI. נסו שוב.",
  refused: "ה-AI סירב לבקשה הזו. נסו לנסח אותה אחרת.",
  too_large: "התוכן ארוך מדי לעיבוד בבקשה אחת. נסו קובץ או טקסט קצר יותר.",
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
