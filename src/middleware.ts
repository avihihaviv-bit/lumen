import { NextResponse, type NextRequest } from "next/server";
import { databaseUrl } from "@/lib/db-url";

const PUBLIC = ["/", "/login", "/register"];

/** Cheap gate: redirect visitors without a session cookie away from app routes. Real validation happens server-side. */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSession = req.cookies.has("lumen_session");
  if (pathname.startsWith("/api/")) return NextResponse.next();
  // Demo mode (no database configured): open straight into the app as a guest — no login screen.
  if (!hasSession && !databaseUrl()) {
    const url = req.nextUrl.clone();
    url.pathname = "/api/guest";
    url.search = PUBLIC.includes(pathname) ? "" : `?next=${encodeURIComponent(pathname + req.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  if (!hasSession && !PUBLIC.includes(pathname)) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/|favicon|icon|manifest|.*\\.(?:svg|png|jpg|ico|webmanifest)$).*)"] };
