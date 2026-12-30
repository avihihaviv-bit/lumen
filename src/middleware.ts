import { NextResponse, type NextRequest } from "next/server";

/** No login screen: anyone without a session cookie is signed in automatically as a personal user. */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/")) return NextResponse.next();
  if (!req.cookies.has("lumen_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/api/guest";
    url.search = ["/", "/login", "/register"].includes(pathname) ? "" : `?next=${encodeURIComponent(pathname + req.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/|favicon|icon|manifest|sw\\.js|.*\\.(?:svg|png|jpg|ico|webmanifest)$).*)"] };
