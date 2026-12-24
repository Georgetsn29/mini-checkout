import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

export function createDb(connectionString: string) {
  const pool = new pg.Pool({ connectionString, max: 10 });
  return { pool, db: drizzle(pool, { schema }) };
}

// Reuse one pool across hot reloads in development.
const cache = globalThis as unknown as { shop?: ReturnType<typeof createDb> };

export function getDb(): Db {
  if (!cache.shop) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    cache.shop = createDb(url);
  }
  return cache.shop.db;
}
