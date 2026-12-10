// Tiny SVG latency chart: hourly average response time over 24h.
export function Sparkline({ points }: { points: { t: string; ms: number }[] }) {
  if (points.length < 2) return <span className="font-mono text-xs text-muted">not enough data</span>;
  const w = 160;
  const h = 32;
  const max = Math.max(...points.map((p) => p.ms));
  const min = Math.min(...points.map((p) => p.ms));
  const range = Math.max(max - min, 1);
  const d = points
    .map((p, i) => {
      const x = (i / (points.length - 1)) * w;
      const y = h - 2 - ((p.ms - min) / range) * (h - 4);
      return `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-label={`Response time, ${min}–${max} ms`}>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.5" className="text-muted" />
    </svg>
  );
}
