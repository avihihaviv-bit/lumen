import { NextResponse, type NextRequest } from "next/server";
import { createGuestSession } from "@/server/services/guest";
import { checkRateLimit } from "@/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Signs in a fresh guest and continues to the requested page. Used for instant access in demo mode. */
export async function GET(req: NextRequest) {
  const next = req.nextUrl.searchParams.get("next");
  const target = next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/api/") && next !== "/login" && next !== "/register" && next !== "/" ? next : "/dashboard";
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!checkRateLimit(`${ip}:guest`, 30)) return new NextResponse(
      `<!doctype html><html dir="rtl" lang="he"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>רגע אחד</title><body style="font-family:sans-serif;padding:2rem"><h1>יותר מדי כניסות מהרשת הזו</h1><p>חכו כמה דקות ונסו שוב.</p><p><a href="">ניסיון נוסף</a></p></body></html>`,
      { status: 429, headers: { "content-type": "text/html; charset=utf-8", "retry-after": "300" } },
    );
  try {
    await createGuestSession();
  } catch (e) {
    console.error("[guest]", e);
    // Never redirect here: /login sends demo visitors back to this route, which would loop.
    const msg = e instanceof Error ? e.message : String(e);
    return new NextResponse(
      `<!doctype html><html dir="rtl" lang="he"><meta charset="utf-8"><body style="font-family:sans-serif;padding:2rem"><h1>לא ניתן להפעיל את מצב ההדגמה</h1><p>חברו מסד נתונים (Vercel → Storage → Neon) ובצעו Redeploy.</p><pre dir="ltr" style="white-space:pre-wrap;color:#888">${msg.replace(/[<>&]/g, "")}</pre></body></html>`,
      { status: 500, headers: { "content-type": "text/html; charset=utf-8" } },
    );
  }
  return NextResponse.redirect(new URL(target, req.url));
}
