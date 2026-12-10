import { formatDuration } from "./uptime";

export function ago(iso: string, now: number) {
  return `${formatDuration(Math.max(now - new Date(iso).getTime(), 0))} ago`;
}
