import { Pool } from "pg";

// One pool per process. In dev, keep it across hot reloads.
const globalForPg = globalThis as unknown as { pgPool?: Pool };

export const pool =
  globalForPg.pgPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.PG_POOL_MAX ?? 5),
  });

if (process.env.NODE_ENV !== "production") globalForPg.pgPool = pool;
