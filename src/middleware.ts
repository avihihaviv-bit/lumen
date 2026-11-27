import { NextResponse, type NextRequest } from "next/server";

const PUBLIC = ["/", "/login", "/register"];

/** Cheap gate: redirect visitors without a session cookie away from app routes. Real validation happens server-side. */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSession = req.cookies.has("lumen_session");
  if (!hasSession && !PUBLIC.includes(pathname) && !pathname.startsWith("/api/")) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/|favicon|icon|manifest|.*\\.(?:svg|png|jpg|ico|webmanifest)$).*)"] };
