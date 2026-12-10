import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";
import { parseConfig } from "../src/lib/config";
import { evaluate } from "../src/lib/incidents";
import { migrate } from "../src/lib/migrate";
import { formatDuration } from "../src/lib/uptime";
import { sendAlert } from "./alerts";
import { runCheck } from "./check";
import { log } from "./log";
import { syncMonitors } from "./sync";

const CONFIG_PATH = process.env.MONITORS_FILE ?? path.resolve("monitors.yml");
const MIGRATIONS_DIR = process.env.MIGRATIONS_DIR ?? path.resolve("migrations");
const RETENTION_DAYS = Number(process.env.RETENTION_DAYS ?? 90);
const HEARTBEAT_FILE = "/tmp/worker-heartbeat";

type MonitorRow = {
  id: number;
  slug: string;
  name: string;
  url: string;
  method: string;
  expected_status: number;
  interval_seconds: number;
  timeout_ms: number;
  failure_threshold: number;
};

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
const timers: NodeJS.Timeout[] = [];
let stopping = false;

async function checkAndRecord(m: MonitorRow) {
  const result = await runCheck(m);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "INSERT INTO checks (monitor_id, ok, status_code, latency_ms, error) VALUES ($1,$2,$3,$4,$5)",
      [m.id, result.ok, result.statusCode, result.latencyMs, result.error],
    );
    const recent = await client.query(
      "SELECT ok, error, status_code FROM checks WHERE monitor_id = $1 ORDER BY checked_at DESC, id DESC LIMIT $2",
      [m.id, m.failure_threshold],
    );
    const open = await client.query(
      "SELECT id, started_at FROM incidents WHERE monitor_id = $1 AND resolved_at IS NULL FOR UPDATE",
      [m.id],
    );
    const action = evaluate(
      recent.rows.map((r) => ({ ok: r.ok, error: r.error, statusCode: r.status_code })),
      open.rowCount! > 0,
      m.failure_threshold,
    );

    if (action.type === "open") {
      await client.query(
        "INSERT INTO incidents (monitor_id, started_at, cause) VALUES ($1, now(), $2)",
        [m.id, action.cause],
      );
    } else if (action.type === "resolve") {
      await client.query("UPDATE incidents SET resolved_at = now() WHERE id = $1", [open.rows[0].id]);
    }
    await client.query("COMMIT");

    if (action.type === "open") {
      log.warn("incident opened", { monitor: m.slug, cause: action.cause });
      await sendAlert({ type: "opened", monitor: m.name, url: m.url, cause: action.cause }, log);
    } else if (action.type === "resolve") {
      const downtime = formatDuration(Date.now() - new Date(open.rows[0].started_at).getTime());
      log.info("incident resolved", { monitor: m.slug, downtime });
      await sendAlert({ type: "resolved", monitor: m.name, url: m.url, downtime }, log);
    }
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    log.error("failed to record check", { monitor: m.slug, error: (err as Error).message });
  } finally {
    client.release();
  }
}

function schedule(m: MonitorRow) {
  let running = false;
  const tick = async () => {
    if (running || stopping) return; // never overlap checks for the same monitor
    running = true;
    try {
      await checkAndRecord(m);
    } finally {
      running = false;
    }
  };
  // Spread first checks over the interval so they don't all fire at once.
  const jitter = Math.floor(Math.random() * Math.min(m.interval_seconds, 10) * 1000);
  timers.push(
    setTimeout(() => {
      void tick();
      timers.push(setInterval(tick, m.interval_seconds * 1000));
    }, jitter),
  );
}

async function pruneOldChecks() {
  const { rowCount } = await pool.query(
    "DELETE FROM checks WHERE checked_at < now() - make_interval(days => $1)",
    [RETENTION_DAYS],
  );
  if (rowCount) log.info("pruned old checks", { rows: rowCount });
}

async function main() {
  await migrate(pool, MIGRATIONS_DIR, (msg) => log.info(msg));
  const config = parseConfig(await readFile(CONFIG_PATH, "utf8"));
  await syncMonitors(pool, config.monitors);

  const { rows } = await pool.query<MonitorRow>("SELECT * FROM monitors WHERE enabled ORDER BY id");
  rows.forEach(schedule);
  log.info("worker started", { monitors: rows.map((m) => m.slug) });

  await pruneOldChecks();
  timers.push(setInterval(() => void pruneOldChecks().catch((e) => log.error("prune failed", { error: e.message })), 6 * 3600_000));

  // Docker healthcheck reads this file's age.
  const beat = () => writeFile(HEARTBEAT_FILE, String(Date.now())).catch(() => undefined);
  await beat();
  timers.push(setInterval(beat, 15_000));
}

async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  log.info("shutting down", { signal });
  timers.forEach((t) => clearTimeout(t));
  await pool.end();
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

main().catch((err) => {
  log.error("worker failed to start", { error: (err as Error).message });
  process.exit(1);
});
