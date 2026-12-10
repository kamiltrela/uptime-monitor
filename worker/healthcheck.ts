// Exit 0 if the worker wrote a heartbeat in the last minute.
import { readFileSync } from "node:fs";
try {
  const last = Number(readFileSync("/tmp/worker-heartbeat", "utf8"));
  process.exit(Date.now() - last < 60_000 ? 0 : 1);
} catch {
  process.exit(1);
}
