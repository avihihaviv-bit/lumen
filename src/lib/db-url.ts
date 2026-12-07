/**
 * The database URL. DATABASE_URL is preferred; POSTGRES_URL is what Vercel's
 * one-click Postgres (Neon) integration sets, so it works without extra setup.
 * Safe to import from middleware (no Node APIs).
 */
export function databaseUrl(): string | undefined {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || undefined;
}

/** Transaction poolers (Supabase :6543, Neon "-pooler") don't support prepared statements. */
export function supportsPreparedStatements(url: string) {
  if (process.env.DATABASE_PREPARE === "false") return false;
  if (process.env.DATABASE_PREPARE === "true") return true;
  return !(/:6543\//.test(url) || /-pooler\./.test(url) || /pgbouncer=true/.test(url));
}
