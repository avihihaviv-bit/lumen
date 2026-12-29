import { sql } from "drizzle-orm";
import { buildProviders } from "@/server/ai/router/config";
import { db, rowsOf } from "@/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Setup diagnostics: reports configuration problems without exposing secrets. */
export async function GET() {
  const checks: Record<string, string> = {
    DATABASE_URL: process.env.DATABASE_URL ? "set" : process.env.POSTGRES_URL ? "set (POSTGRES_URL)" : "not set — demo mode (in-memory database, data resets on restart)",
    AI: buildProviders().some((p) => p.keys.length) ? "server key set" : "no server key (students can add their own on the AI keys page)",
  };
  let ok = true;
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
      // The full error can hold the server's address and user name: it goes to the log only.
      console.error("[health]", e);
      const code = (e as { code?: unknown; cause?: { code?: unknown } })?.code ?? (e as { cause?: { code?: unknown } })?.cause?.code;
      checks.database = `connection failed${typeof code === "string" ? ` (${code})` : ""}. See the server log.`;
    }
  }
  return Response.json({ ok, checks }, { status: ok ? 200 : 503 });
}
