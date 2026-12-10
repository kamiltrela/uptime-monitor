import { Suspense } from "react";
import { connection } from "next/server";
import { getIncidents, getMonitors, type MonitorSummary } from "@/lib/queries";
import { formatDuration, formatPercent, uptimePercent } from "@/lib/uptime";
import { UptimeBar } from "@/components/UptimeBar";
import { Sparkline } from "@/components/Sparkline";
import { ago } from "@/lib/time";

export default function StatusPage() {
  return (
    <>
      <header className="flex items-baseline justify-between">
        <h1 className="font-mono text-sm font-medium">status.kamiltrela.com</h1>
        <a href="https://kamiltrela.com/projects/status" className="text-sm text-muted hover:text-foreground">
          How this works →
        </a>
      </header>
      <Suspense fallback={<p className="mt-12 text-muted">Loading status…</p>}>
        <Status />
      </Suspense>
    </>
  );
}

function overall(monitors: MonitorSummary[]) {
  const down = monitors.filter((m) => m.openIncidentSince);
  if (down.length === 0) return { text: "All systems operational", cls: "bg-up" };
  if (down.length === monitors.length) return { text: "Major outage", cls: "bg-down" };
  return { text: `${down.length} of ${monitors.length} services down`, cls: "bg-degraded" };
}

async function Status() {
  await connection(); // always read fresh data at request time
  const [monitors, incidents] = await Promise.all([getMonitors(), getIncidents(10)]);
  // eslint-disable-next-line react-hooks/purity -- server component rendered per request
  const now = Date.now();
  const o = overall(monitors);

  return (
    <>
      <div className={`mt-10 rounded px-5 py-4 font-medium text-white ${o.cls}`}>{o.text}</div>

      <section className="mt-10 space-y-10">
        {monitors.map((m) => {
          const state = m.openIncidentSince ? "down" : m.up === null ? "pending" : "up";
          return (
            <article key={m.id}>
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-medium">
                  <span
                    className={`mr-2 inline-block size-2 rounded-full ${
                      state === "down" ? "bg-down" : state === "up" ? "bg-up" : "bg-nodata"
                    }`}
                  />
                  {m.name}
                </h2>
                <span className="font-mono text-xs text-muted">
                  {formatPercent(uptimePercent(m.uptime90d.total, m.uptime90d.failed))} · 90 days
                </span>
              </div>
              <div className="mt-3">
                <UptimeBar days={m.days} />
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-xs text-muted sm:grid-cols-4">
                <div>
                  <dt className="inline">24h </dt>
                  <dd className="inline text-foreground">
                    {formatPercent(uptimePercent(m.uptime24h.total, m.uptime24h.failed))}
                  </dd>
                </div>
                <div>
                  <dt className="inline">30d </dt>
                  <dd className="inline text-foreground">
                    {formatPercent(uptimePercent(m.uptime30d.total, m.uptime30d.failed))}
                  </dd>
                </div>
                <div>
                  <dt className="inline">avg </dt>
                  <dd className="inline text-foreground">{m.avgLatency24h !== null ? `${m.avgLatency24h} ms` : "—"}</dd>
                </div>
                <div className="flex items-center justify-end">
                  <Sparkline points={m.latency24h} />
                </div>
              </dl>
              {m.openIncidentSince && (
                <p className="mt-2 text-sm text-down">Down for {formatDuration(now - new Date(m.openIncidentSince).getTime())}</p>
              )}
            </article>
          );
        })}
      </section>

      <section className="mt-16">
        <h2 className="font-mono text-xs uppercase tracking-widest text-muted">Recent incidents</h2>
        {incidents.length === 0 ? (
          <p className="mt-4 text-sm text-muted">No incidents recorded.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-y border-line text-sm">
            {incidents.map((i) => (
              <li key={i.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
                <span>
                  <span className="font-medium">{i.monitorName}</span>{" "}
                  <span className="text-muted">{i.cause}</span>
                </span>
                <span className="font-mono text-xs text-muted">
                  {i.resolvedAt
                    ? `resolved after ${formatDuration(new Date(i.resolvedAt).getTime() - new Date(i.startedAt).getTime())} · ${ago(i.startedAt, now)}`
                    : `ongoing · started ${ago(i.startedAt, now)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="mt-16 font-mono text-xs text-muted">
        Checks run every 60 seconds from the same server. Times in UTC. ·{" "}
        <a href="/api/status" className="hover:text-foreground">JSON API</a> ·{" "}
        <a href="https://github.com/kamiltrela/uptime-monitor" className="hover:text-foreground">Source</a>
      </footer>
    </>
  );
}
