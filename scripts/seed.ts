// Fill a local database with 90 days of fake history so the status page has something to show.
// Never run this against production.
import path from "node:path";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { parseConfig } from "../src/lib/config";
import { migrate } from "../src/lib/migrate";
import { syncMonitors } from "../worker/sync";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("refusing to seed in production");
  await migrate(pool, path.resolve("migrations"));
  await syncMonitors(pool, parseConfig(readFileSync("monitors.yml", "utf8")).monitors);
  await pool.query("TRUNCATE checks, incidents");
  const { rows } = await pool.query("SELECT id, slug FROM monitors WHERE enabled");

  for (const [i, m] of rows.entries()) {
    const base = 80 + i * 40;
    // one check every 10 minutes for 90 days
    await pool.query(
      `INSERT INTO checks (monitor_id, checked_at, ok, status_code, latency_ms, error)
       SELECT $1, t,
              NOT (t BETWEEN now() - interval '${12 + i * 17} days' AND now() - interval '${12 + i * 17} days' + interval '${20 + i * 25} minutes'),
              200, ($2 + 40 * random() + 30 * sin(extract(hour from t) / 3.8))::int, NULL
       FROM generate_series(now() - interval '90 days', now(), interval '10 minutes') t`,
      [m.id, base],
    );
    await pool.query(
      `UPDATE checks SET status_code = 503, latency_ms = NULL, error = 'Expected HTTP 200, got 503' WHERE monitor_id = $1 AND NOT ok`,
      [m.id],
    );
    await pool.query(
      `INSERT INTO incidents (monitor_id, started_at, resolved_at, cause)
       SELECT $1, min(checked_at), max(checked_at) + interval '10 minutes', 'Expected HTTP 200, got 503'
       FROM checks WHERE monitor_id = $1 AND NOT ok HAVING count(*) > 0`,
      [m.id],
    );
  }
  console.log(`seeded ${rows.length} monitors`);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
