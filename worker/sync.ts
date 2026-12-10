import type { Pool } from "pg";
import type { MonitorConfig } from "../src/lib/config";

/** Make the monitors table match the config file. Removed monitors are disabled, not deleted. */
export async function syncMonitors(pool: Pool, monitors: MonitorConfig[]) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const m of monitors) {
      await client.query(
        `INSERT INTO monitors (slug, name, url, method, expected_status, interval_seconds, timeout_ms, failure_threshold, enabled)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE)
         ON CONFLICT (slug) DO UPDATE SET
           name = EXCLUDED.name, url = EXCLUDED.url, method = EXCLUDED.method,
           expected_status = EXCLUDED.expected_status, interval_seconds = EXCLUDED.interval_seconds,
           timeout_ms = EXCLUDED.timeout_ms, failure_threshold = EXCLUDED.failure_threshold, enabled = TRUE`,
        [m.slug, m.name, m.url, m.method, m.expected_status, m.interval_seconds, m.timeout_ms, m.failure_threshold],
      );
    }
    await client.query("UPDATE monitors SET enabled = FALSE WHERE NOT (slug = ANY($1))", [monitors.map((m) => m.slug)]);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
