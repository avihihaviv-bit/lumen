import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

async function main() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) {
    // Lets `next build` succeed in environments without a database (CI, previews).
    console.warn("[migrate] DATABASE_URL is not set — skipping migrations.");
    return;
  }
  const client = postgres(url, { max: 1, prepare: process.env.DATABASE_PREPARE === "false" || /:6543\/|-pooler\.|pgbouncer=true/.test(url) ? false : true, onnotice: () => {} });
  try {
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    console.log("[migrate] Migrations applied");
  } finally {
    await client.end();
  }
}
main().catch((e) => {
  console.error("[migrate] FAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
