import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and configure a Postgres database.");
}

// Reuse the connection across hot reloads in development.
const globalForDb = globalThis as unknown as { __pg?: ReturnType<typeof postgres> };
const client =
  globalForDb.__pg ??
  postgres(url, {
    max: process.env.NODE_ENV === "production" ? 5 : 10,
    // Supabase / PgBouncer transaction pooling does not support prepared statements.
    prepare: process.env.DATABASE_PREPARE !== "false",
  });
if (process.env.NODE_ENV !== "production") globalForDb.__pg = client;

export const db = drizzle(client, { schema });
export type DB = typeof db;
export { schema };
