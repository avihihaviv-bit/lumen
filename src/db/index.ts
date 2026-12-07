import "server-only";
import fs from "node:fs";
import path from "node:path";
import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import { drizzle as drizzleLite } from "drizzle-orm/pglite";
import postgres from "postgres";
import * as schema from "./schema";
import { databaseUrl, supportsPreparedStatements } from "@/lib/db-url";

type Db = ReturnType<typeof drizzlePg<typeof schema>>;

const g = globalThis as unknown as { __db?: Db; __demo?: boolean };

/** True when running without DATABASE_URL: an in-memory Postgres (PGlite) is used and data resets on restart. */
export const isDemoDb = () => !databaseUrl();

/**
 * The connection is created on first use, not at import time, so `next build`
 * works without DATABASE_URL. Without one, a demo database runs in memory.
 */
function connect(): Db {
  if (g.__db) return g.__db;
  const url = databaseUrl();
  if (url) {
    const client = postgres(url, {
      max: process.env.NODE_ENV === "production" ? 5 : 10,
      // Supabase / PgBouncer transaction pooling does not support prepared statements.
      prepare: supportsPreparedStatements(url),
      onnotice: () => {},
    });
    g.__db = drizzlePg(client, { schema });
  } else {
    g.__db = demoDb();
    g.__demo = true;
  }
  return g.__db;
}

/** In-memory Postgres with all migrations applied before the first query runs. */
function demoDb(): Db {
  // Loaded lazily so production deployments with a real database never load the WASM build.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PGlite } = require("@electric-sql/pglite") as typeof import("@electric-sql/pglite");
  const raw = new PGlite();
  const ready = (async () => {
    const dir = path.join(process.cwd(), "drizzle");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    for (const f of files) {
      for (const stmt of fs.readFileSync(path.join(dir, f), "utf8").split("--> statement-breakpoint")) {
        if (stmt.trim()) await raw.exec(stmt);
      }
    }
  })();
  const client = new Proxy(raw, {
    get(t, p, r) {
      const v = Reflect.get(t, p, r);
      if (typeof v !== "function") return v;
      if (p === "query" || p === "exec" || p === "transaction") return async (...a: unknown[]) => (await ready, (v as (...x: unknown[]) => unknown).apply(t, a));
      return v.bind(t);
    },
  });
  return drizzleLite(client, { schema }) as unknown as Db;
}

export const db: Db = new Proxy({} as Db, {
  get(_, prop, receiver) {
    const real = connect();
    const v = Reflect.get(real, prop, receiver);
    return typeof v === "function" ? v.bind(real) : v;
  },
});

/** Raw `db.execute` returns an array on postgres-js and `{ rows }` on PGlite. */
export function rowsOf<T>(r: unknown): T[] {
  return (Array.isArray(r) ? r : ((r as { rows?: T[] })?.rows ?? [])) as T[];
}

export type DB = Db;
export { schema };
