import { z } from "zod";
import { parse } from "yaml";

export const monitorSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  url: z.url(),
  method: z.enum(["GET", "HEAD"]).default("GET"),
  expected_status: z.number().int().default(200),
  interval_seconds: z.number().int().min(10).default(60),
  timeout_ms: z.number().int().min(500).max(60_000).default(10_000),
  failure_threshold: z.number().int().min(1).default(3),
});

export const configSchema = z.object({
  monitors: z.array(monitorSchema).refine(
    (ms) => new Set(ms.map((m) => m.slug)).size === ms.length,
    "monitor slugs must be unique",
  ),
});

export type MonitorConfig = z.infer<typeof monitorSchema>;

export function parseConfig(text: string) {
  return configSchema.parse(parse(text));
}
