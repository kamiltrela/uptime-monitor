import type { CheckResult } from "../src/lib/incidents";

export type Target = { url: string; method: string; expected_status: number; timeout_ms: number };

export async function runCheck(t: Target): Promise<CheckResult & { latencyMs: number | null }> {
  const started = performance.now();
  try {
    const res = await fetch(t.url, {
      method: t.method,
      redirect: "follow",
      signal: AbortSignal.timeout(t.timeout_ms),
      headers: { "user-agent": "kamiltrela-uptime-monitor/1.0" },
    });
    // Drain the body so the connection can be reused.
    await res.arrayBuffer().catch(() => undefined);
    const latencyMs = Math.round(performance.now() - started);
    const ok = res.status === t.expected_status;
    return {
      ok,
      statusCode: res.status,
      latencyMs,
      error: ok ? null : `Expected HTTP ${t.expected_status}, got ${res.status}`,
    };
  } catch (err) {
    const e = err as Error & { cause?: { code?: string } };
    const message =
      e.name === "TimeoutError"
        ? `Timed out after ${t.timeout_ms}ms`
        : (e.cause?.code ?? e.message ?? "Request failed");
    return { ok: false, statusCode: null, latencyMs: null, error: message };
  }
}
