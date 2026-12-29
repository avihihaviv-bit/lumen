/**
 * Saving a file in the user's own Google Drive, straight from the browser. The permission asked for (drive.file) covers only
 * files this app creates: it can't see anything else in the Drive. The access token stays in memory in this tab and never
 * reaches our server. A client ID isn't a secret; there is no client secret here.
 */
const SCOPE = "https://www.googleapis.com/auth/drive.file";
type TokenReply = { access_token?: string; expires_in?: string | number; error?: string };
type TokenClient = { requestAccessToken: () => void };
type Google = { accounts: { oauth2: { initTokenClient: (o: { client_id: string; scope: string; callback: (r: TokenReply) => void; error_callback: (e: { type?: string }) => void }) => TokenClient } } };
const google = () => (window as unknown as { google?: Google }).google;

let script: Promise<void> | null = null;
/** Loads Google's sign-in ahead of the tap, as browsers open its window only right after one. */
export function loadGoogle(): Promise<void> {
  if (google()?.accounts?.oauth2) return Promise.resolve();
  return (script ??= new Promise<void>((done, fail) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => done();
    s.onerror = () => {
      script = null;
      s.remove();
      fail(new Error("לא הצלחנו להתחבר ל-Google. בדקו את החיבור לאינטרנט, או הורידו את הקובץ."));
    };
    document.head.append(s);
  }));
}

let token: { value: string; until: number } | null = null;
const BLOCKED = "לא ניתנה הרשאה לשמור ב-Drive. אם Google כתבה שבית הספר חוסם את האפליקציה, הורידו את הקובץ והעלו אותו בעצמכם.";

function askToken(clientId: string): Promise<string> {
  if (token && token.until > Date.now()) return Promise.resolve(token.value);
  return new Promise((done, fail) => {
    const g = google();
    if (!g) return fail(new Error("החיבור ל-Google עוד נטען. נסו שוב בעוד רגע."));
    g.accounts.oauth2
      .initTokenClient({
        client_id: clientId,
        scope: SCOPE,
        callback: (r) => {
          if (!r.access_token) return fail(new Error(BLOCKED));
          token = { value: r.access_token, until: Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60_000 };
          done(r.access_token);
        },
        error_callback: (e) => fail(new Error(e.type === "popup_failed_to_open" ? "הדפדפן חסם את החלון של Google. אשרו חלונות קופצים לאתר ונסו שוב." : BLOCKED)),
      })
      .requestAccessToken();
  });
}

/** Saves the file in the user's Drive and gives a link to it. Must be called right from a tap. */
export async function saveToDrive(clientId: string, file: File): Promise<{ link: string }> {
  const access = await askToken(clientId);
  const auth = { Authorization: `Bearer ${access}` };
  const failed = async (r: Response | null) => {
    if (r?.status === 401) token = null;
    const reason = r ? ((await r.json().catch(() => null)) as { error?: { errors?: { reason?: string }[] } } | null)?.error?.errors?.[0]?.reason : null;
    return new Error(
      reason === "storageQuotaExceeded" ? "אין מקום פנוי ב-Drive." : r?.status === 401 ? "החיבור ל-Google פג. נסו שוב." : r?.status === 403 ? BLOCKED : "השמירה ב-Drive לא הצליחה. נסו שוב, או הורידו את הקובץ.",
    );
  };
  const start = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,webViewLink", {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": file.type, "X-Upload-Content-Length": String(file.size) },
    body: JSON.stringify({ name: file.name, mimeType: file.type }),
  }).catch(() => null);
  const to = start?.ok ? start.headers.get("Location") : null;
  if (!to) throw await failed(start);
  const sent = await fetch(to, { method: "PUT", headers: { "Content-Type": file.type }, body: file }).catch(() => null);
  if (!sent?.ok) throw await failed(sent);
  const saved = (await sent.json()) as { id: string; webViewLink?: string };
  return { link: saved.webViewLink ?? `https://drive.google.com/file/d/${encodeURIComponent(saved.id)}/view` };
}
