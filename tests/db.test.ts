// Integration test against a real Postgres. Runs when DATABASE_URL is set (CI provides one).
import path from "node:path";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrate } from "../src/lib/migrate";
import { syncMonitors } from "../worker/sync";

const url = process.env.DATABASE_URL;

describe.skipIf(!url)("database", () => {
  const pool = new Pool({ connectionString: url });

  beforeAll(async () => {
    await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await migrate(pool, path.resolve("migrations"));
  });
  afterAll(() => pool.end());

  it("migrations are idempotent", async () => {
    await migrate(pool, path.resolve("migrations"));
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM schema_migrations");
    expect(rows[0].n).toBeGreaterThan(0);
  });

  it("syncs monitors and disables removed ones without deleting history", async () => {
    const base = { method: "GET" as const, expected_status: 200, interval_seconds: 60, timeout_ms: 5000, failure_threshold: 3 };
    await syncMonitors(pool, [
      { ...base, slug: "a", name: "A", url: "https://a.test" },
      { ...base, slug: "b", name: "B", url: "https://b.test" },
    ]);
    await syncMonitors(pool, [{ ...base, slug: "a", name: "A renamed", url: "https://a.test" }]);
    const { rows } = await pool.query("SELECT slug, name, enabled FROM monitors ORDER BY slug");
    expect(rows).toEqual([
      { slug: "a", name: "A renamed", enabled: true },
      { slug: "b", name: "B", enabled: false },
    ]);
  });

  it("allows only one open incident per monitor", async () => {
    const { rows } = await pool.query("SELECT id FROM monitors WHERE slug = 'a'");
    const id = rows[0].id;
    await pool.query("INSERT INTO incidents (monitor_id, started_at, cause) VALUES ($1, now(), 'x')", [id]);
    await expect(
      pool.query("INSERT INTO incidents (monitor_id, started_at, cause) VALUES ($1, now(), 'y')", [id]),
    ).rejects.toThrow(/incidents_one_open/);
  });
});
