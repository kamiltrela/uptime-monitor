import { connection } from "next/server";
import { getIncidents, getMonitors } from "@/lib/queries";
import { uptimePercent } from "@/lib/uptime";

export async function GET() {
  await connection();
  const [monitors, incidents] = await Promise.all([getMonitors(), getIncidents(20)]);
  return Response.json({
    monitors: monitors.map((m) => ({
      slug: m.slug,
      name: m.name,
      status: m.openIncidentSince ? "down" : m.up === null ? "pending" : "up",
      lastCheckedAt: m.lastCheckedAt,
      uptime: {
        "24h": uptimePercent(m.uptime24h.total, m.uptime24h.failed),
        "30d": uptimePercent(m.uptime30d.total, m.uptime30d.failed),
        "90d": uptimePercent(m.uptime90d.total, m.uptime90d.failed),
      },
      avgLatencyMs24h: m.avgLatency24h,
    })),
    incidents,
  });
}
