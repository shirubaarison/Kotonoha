import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

function normalizePgSslMode(url: string): string {
  // pg v8.16+ warns on sslmode=require because it aliases verify-full;
  // promote explicitly to verify-full when no libpq compat override is set.
  if (
    url.includes("sslmode=require") &&
    !url.includes("uselibpqcompat=")
  ) {
    return url.replace(/sslmode=require\b/g, "sslmode=verify-full");
  }
  return url;
}

// Prefer pooled connection string (e.g. Neon pgbouncer) at runtime;
// drizzle-kit uses direct DATABASE_URL for schema migrations.
const connectionString = normalizePgSslMode(
  process.env.DATABASE_URL_POOLED ||
    process.env.DATABASE_URL ||
    "postgresql://outputlab:outputlab@localhost:5432/outputlab"
);

const globalForDb = globalThis as unknown as {
  pool: Pool | undefined;
};

const pool =
  globalForDb.pool ??
  new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 20_000,
  });

globalForDb.pool = pool;

export const db = drizzle(pool, { schema });
