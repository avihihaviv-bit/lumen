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
  if (!checkRateLimit(`${ip}:guest`, 30)) return new NextResponse("Too many requests", { status: 429 });
  try {
    await createGuestSession();
  } catch (e) {
    console.error("[guest]", e);
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.redirect(new URL(target, req.url));
}
