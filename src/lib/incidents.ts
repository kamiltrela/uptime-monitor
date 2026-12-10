// Pure incident logic, kept free of I/O so it can be unit tested.

export type CheckResult = { ok: boolean; error: string | null; statusCode: number | null };

export type IncidentAction =
  | { type: "none" }
  | { type: "open"; cause: string }
  | { type: "resolve" };

/**
 * Decide what to do after a new check.
 * @param recent latest checks first, at least `threshold` long when available
 * @param hasOpenIncident whether the monitor already has an unresolved incident
 * @param threshold consecutive failures needed to open an incident
 */
export function evaluate(
  recent: CheckResult[],
  hasOpenIncident: boolean,
  threshold: number,
): IncidentAction {
  const latest = recent[0];
  if (!latest) return { type: "none" };

  if (hasOpenIncident) {
    return latest.ok ? { type: "resolve" } : { type: "none" };
  }

  if (recent.length < threshold) return { type: "none" };
  const window = recent.slice(0, threshold);
  if (window.every((c) => !c.ok)) {
    return { type: "open", cause: describeFailure(latest) };
  }
  return { type: "none" };
}

export function describeFailure(c: CheckResult): string {
  if (c.error) return c.error;
  if (c.statusCode !== null) return `Unexpected HTTP ${c.statusCode}`;
  return "Check failed";
}
