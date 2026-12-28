"use client";

/**
 * Server actions are plain requests, and when the connection drops they throw: buttons stay on "loading" for good and
 * nothing is said. Here a request that never got an answer from the app comes back as the usual { ok: false, error },
 * which every button already knows how to show.
 */
const OFFLINE = "אין חיבור לשרת. בדקו את האינטרנט ונסו שוב.";
const TOO_BIG = "הקבצים גדולים מדי לשליחה אחת. נסו קובץ קטן יותר.";
const FAILED = "השרת לא ענה כמו שצריך. נסו שוב בעוד רגע.";
const UPDATED = "האתר התעדכן. רעננו את הדף ונסו שוב.";

const failed = (error: string) =>
  new Response(`0:{"a":"$@1","f":"","b":""}\n1:${JSON.stringify({ ok: false, error })}\n`, { status: 200, headers: { "content-type": "text/x-component" } });

function isAction(init?: RequestInit) {
  const h = init?.headers;
  if (!h) return false;
  return h instanceof Headers ? h.has("next-action") : !Array.isArray(h) && Object.keys(h).some((k) => k.toLowerCase() === "next-action");
}

declare global {
  interface Window {
    __lumenActions?: boolean;
  }
}

if (typeof window !== "undefined" && !window.__lumenActions) {
  window.__lumenActions = true;
  const send = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    if (!isAction(init)) return send(input, init);
    let res: Response;
    try {
      res = await send(input, init);
    } catch {
      return failed(OFFLINE);
    }
    if (res.headers.get("x-nextjs-action-not-found") === "1") return failed(UPDATED);
    if (res.status === 413) return failed(TOO_BIG);
    if (res.headers.get("content-type")?.startsWith("text/x-component") || res.headers.has("x-action-redirect")) return res;
    return failed(FAILED);
  };
}

export {};
