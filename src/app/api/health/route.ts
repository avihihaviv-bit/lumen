import { sql } from "drizzle-orm";
import { db, isDemoDb, rowsOf } from "@/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Setup diagnostics: reports configuration problems without exposing secrets. */
export async function GET() {
  const checks: Record<string, string> = {
    DATABASE_URL: process.env.DATABASE_URL ? "set" : process.env.POSTGRES_URL ? "set (POSTGRES_URL)" : "not set — demo mode (in-memory database, data resets on restart)",
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY ? "set" : "not set (AI features disabled)",
  };
  let ok = true;
  void isDemoDb;
  {
    try {
      await db.execute(sql`select 1`);
      checks.database = "connected";
      const r = await db.execute<{ t: string | null }>(sql`select to_regclass('public.users')::text as t`);
      const t = rowsOf<{ t: string | null }>(r)[0]?.t;
      checks.migrations = t ? "applied" : "NOT APPLIED (run npm run db:migrate)";
      if (!t) ok = false;
    } catch (e) {
      ok = false;
      checks.database = `connection failed: ${e instanceof Error ? e.message.slice(0, 160) : "unknown"}`;
    }
  }
  return Response.json({ ok, checks }, { status: ok ? 200 : 503 });
}
