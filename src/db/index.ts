import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Db = ReturnType<typeof drizzle<typeof schema>>;

const g = globalThis as unknown as { __pg?: ReturnType<typeof postgres>; __db?: Db };

/**
 * The connection is created on first use, not at import time, so `next build`
 * (which imports every route to collect page data) works without DATABASE_URL.
 * A missing variable fails loudly the first time a query actually runs.
 */
function connect(): Db {
  if (g.__db) return g.__db;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and configure a Postgres database.");
  const client = postgres(url, {
    max: process.env.NODE_ENV === "production" ? 5 : 10,
    // Supabase / PgBouncer transaction pooling does not support prepared statements.
    prepare: process.env.DATABASE_PREPARE !== "false",
  });
  g.__pg = client;
  g.__db = drizzle(client, { schema });
  return g.__db;
}

export const db: Db = new Proxy({} as Db, {
  get(_, prop, receiver) {
    const real = connect();
    const v = Reflect.get(real, prop, receiver);
    return typeof v === "function" ? v.bind(real) : v;
  },
});
export type DB = Db;
export { schema };
