import type { Logger } from "./log";

export type AlertEvent =
  | { type: "opened"; monitor: string; url: string; cause: string }
  | { type: "resolved"; monitor: string; url: string; downtime: string };

export function formatAlert(e: AlertEvent): string {
  return e.type === "opened"
    ? `🔴 ${e.monitor} is DOWN: ${e.cause} (${e.url})`
    : `🟢 ${e.monitor} is back UP after ${e.downtime} (${e.url})`;
}

/**
 * Post to a chat webhook. `text` works for Slack, `content` for Discord.
 * Alerting must never crash the worker, so failures are only logged.
 */
export async function sendAlert(e: AlertEvent, log: Logger, url = process.env.ALERT_WEBHOOK_URL) {
  const text = formatAlert(e);
  log.info("alert", { event: e.type, monitor: e.monitor, text });
  if (!url) return;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, content: text }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) log.warn("alert webhook rejected", { status: res.status });
  } catch (err) {
    log.warn("alert webhook failed", { error: (err as Error).message });
  }
}
