import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/lib/config";

describe("monitors.yml", () => {
  it("the checked-in file is valid", () => {
    const cfg = parseConfig(readFileSync("monitors.yml", "utf8"));
    expect(cfg.monitors.length).toBeGreaterThan(0);
  });

  it("applies defaults", () => {
    const cfg = parseConfig("monitors:\n  - { slug: a, name: A, url: 'https://a.test' }\n");
    expect(cfg.monitors[0]).toMatchObject({ method: "GET", expected_status: 200, interval_seconds: 60, failure_threshold: 3 });
  });

  it("rejects duplicate slugs and bad URLs", () => {
    expect(() => parseConfig("monitors:\n  - { slug: a, name: A, url: 'https://a.test' }\n  - { slug: a, name: B, url: 'https://b.test' }\n")).toThrow();
    expect(() => parseConfig("monitors:\n  - { slug: a, name: A, url: 'not a url' }\n")).toThrow();
  });
});
