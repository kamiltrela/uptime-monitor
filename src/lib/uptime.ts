// Helpers for turning raw check counts into what the status page shows.

export type DayBucket = { day: string; total: number; failed: number };

export function uptimePercent(total: number, failed: number): number | null {
  if (total === 0) return null;
  return ((total - failed) / total) * 100;
}

export function formatPercent(p: number | null): string {
  if (p === null) return "—";
  if (p === 100) return "100%";
  // Never round 99.995 up to 100: a reader should see that something failed.
  return `${(Math.floor(p * 100) / 100).toFixed(2)}%`;
}

export type DayState = "up" | "degraded" | "down" | "nodata";

export function dayState(b: DayBucket | undefined): DayState {
  if (!b || b.total === 0) return "nodata";
  const p = uptimePercent(b.total, b.failed)!;
  if (p >= 99.9) return "up";
  if (p >= 95) return "degraded";
  return "down";
}

/** Fill in missing days so the bar always shows `days` entries ending today (UTC). */
export function fillDays(buckets: DayBucket[], days: number, today = new Date()): (DayBucket & { state: DayState })[] {
  const byDay = new Map(buckets.map((b) => [b.day, b]));
  const out: (DayBucket & { state: DayState })[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i));
    const key = d.toISOString().slice(0, 10);
    const b = byDay.get(key) ?? { day: key, total: 0, failed: 0 };
    out.push({ ...b, state: dayState(b) });
  }
  return out;
}

export function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  if (h < 24) return rm ? `${h}h ${rm}m` : `${h}h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d}d ${h % 24}h` : `${d}d`;
}
