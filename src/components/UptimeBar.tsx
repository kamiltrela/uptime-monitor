import { fillDays, formatPercent, uptimePercent, type DayBucket } from "@/lib/uptime";

const color = {
  up: "bg-up",
  degraded: "bg-degraded",
  down: "bg-down",
  nodata: "bg-nodata",
} as const;

export function UptimeBar({ days }: { days: DayBucket[] }) {
  const filled = fillDays(days, 90);
  return (
    <div className="flex h-8 gap-px" role="img" aria-label="Daily uptime for the last 90 days">
      {filled.map((d) => (
        <div
          key={d.day}
          className={`flex-1 rounded-[1px] ${color[d.state]}`}
          title={`${d.day}: ${d.total ? formatPercent(uptimePercent(d.total, d.failed)) : "no data"}`}
        />
      ))}
    </div>
  );
}
