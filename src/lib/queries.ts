import { pool } from "./db";
import type { DayBucket } from "./uptime";

export type MonitorSummary = {
  id: number;
  slug: string;
  name: string;
  url: string;
  up: boolean | null; // null = no checks yet
  lastCheckedAt: string | null;
  openIncidentSince: string | null;
  uptime24h: { total: number; failed: number };
  uptime30d: { total: number; failed: number };
  uptime90d: { total: number; failed: number };
  avgLatency24h: number | null;
  latency24h: { t: string; ms: number }[]; // hourly averages
  days: DayBucket[];
};

export type IncidentRow = {
  id: number;
  monitorName: string;
  startedAt: string;
  resolvedAt: string | null;
  cause: string;
};

export async function getMonitors(): Promise<MonitorSummary[]> {
  const { rows } = await pool.query(`
    SELECT m.id, m.slug, m.name, m.url,
      last.ok AS up, last.checked_at AS last_checked_at,
      open_i.started_at AS open_since,
      COALESCE(s.total_24h, 0) AS total_24h, COALESCE(s.failed_24h, 0) AS failed_24h,
      COALESCE(s.total_30d, 0) AS total_30d, COALESCE(s.failed_30d, 0) AS failed_30d,
      COALESCE(s.total_90d, 0) AS total_90d, COALESCE(s.failed_90d, 0) AS failed_90d,
      s.avg_latency_24h
    FROM monitors m
    LEFT JOIN LATERAL (
      SELECT ok, checked_at FROM checks c WHERE c.monitor_id = m.id ORDER BY checked_at DESC LIMIT 1
    ) last ON TRUE
    LEFT JOIN incidents open_i ON open_i.monitor_id = m.id AND open_i.resolved_at IS NULL
    LEFT JOIN LATERAL (
      SELECT
        count(*) FILTER (WHERE checked_at > now() - interval '24 hours')::int AS total_24h,
        count(*) FILTER (WHERE checked_at > now() - interval '24 hours' AND NOT ok)::int AS failed_24h,
        count(*) FILTER (WHERE checked_at > now() - interval '30 days')::int AS total_30d,
        count(*) FILTER (WHERE checked_at > now() - interval '30 days' AND NOT ok)::int AS failed_30d,
        count(*)::int AS total_90d,
        count(*) FILTER (WHERE NOT ok)::int AS failed_90d,
        round(avg(latency_ms) FILTER (WHERE ok AND checked_at > now() - interval '24 hours'))::int AS avg_latency_24h
      FROM checks c WHERE c.monitor_id = m.id AND c.checked_at > now() - interval '90 days'
    ) s ON TRUE
    WHERE m.enabled
    ORDER BY m.id`);

  const ids = rows.map((r) => r.id);
  const [days, latency] = await Promise.all([
    pool.query(
      `SELECT monitor_id, to_char(date_trunc('day', checked_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
              count(*)::int AS total, count(*) FILTER (WHERE NOT ok)::int AS failed
       FROM checks WHERE monitor_id = ANY($1) AND checked_at > now() - interval '90 days'
       GROUP BY 1, 2`,
      [ids],
    ),
    pool.query(
      `SELECT monitor_id, date_trunc('hour', checked_at) AS t, round(avg(latency_ms))::int AS ms
       FROM checks WHERE monitor_id = ANY($1) AND ok AND checked_at > now() - interval '24 hours'
       GROUP BY 1, 2 ORDER BY 2`,
      [ids],
    ),
  ]);

  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    url: r.url,
    up: r.up,
    lastCheckedAt: r.last_checked_at?.toISOString() ?? null,
    openIncidentSince: r.open_since?.toISOString() ?? null,
    uptime24h: { total: r.total_24h, failed: r.failed_24h },
    uptime30d: { total: r.total_30d, failed: r.failed_30d },
    uptime90d: { total: r.total_90d, failed: r.failed_90d },
    avgLatency24h: r.avg_latency_24h,
    days: days.rows.filter((d) => d.monitor_id === r.id).map(({ day, total, failed }) => ({ day, total, failed })),
    latency24h: latency.rows
      .filter((l) => l.monitor_id === r.id)
      .map((l) => ({ t: l.t.toISOString(), ms: l.ms })),
  }));
}

export async function getIncidents(limit = 20): Promise<IncidentRow[]> {
  const { rows } = await pool.query(
    `SELECT i.id, m.name AS monitor_name, i.started_at, i.resolved_at, i.cause
     FROM incidents i JOIN monitors m ON m.id = i.monitor_id
     ORDER BY i.started_at DESC LIMIT $1`,
    [limit],
  );
  return rows.map((r) => ({
    id: r.id,
    monitorName: r.monitor_name,
    startedAt: r.started_at.toISOString(),
    resolvedAt: r.resolved_at?.toISOString() ?? null,
    cause: r.cause,
  }));
}
