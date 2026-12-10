import { describe, expect, it } from "vitest";
import { dayState, fillDays, formatDuration, formatPercent, uptimePercent } from "../src/lib/uptime";

describe("uptime helpers", () => {
  it("returns null uptime with no data", () => {
    expect(uptimePercent(0, 0)).toBeNull();
    expect(formatPercent(null)).toBe("—");
  });

  it("never rounds a failure up to 100%", () => {
    expect(formatPercent(uptimePercent(100_000, 1))).toBe("99.99%");
    expect(formatPercent(100)).toBe("100%");
  });

  it("classifies days", () => {
    expect(dayState(undefined)).toBe("nodata");
    expect(dayState({ day: "x", total: 1440, failed: 0 })).toBe("up");
    expect(dayState({ day: "x", total: 1000, failed: 20 })).toBe("degraded");
    expect(dayState({ day: "x", total: 100, failed: 50 })).toBe("down");
  });

  it("fills missing days so the bar is always full length", () => {
    const today = new Date("2026-12-10T12:00:00Z");
    const out = fillDays([{ day: "2026-12-09", total: 10, failed: 0 }], 3, today);
    expect(out.map((d) => [d.day, d.state])).toEqual([
      ["2026-12-08", "nodata"],
      ["2026-12-09", "up"],
      ["2026-12-10", "nodata"],
    ]);
  });

  it("formats durations", () => {
    expect(formatDuration(45_000)).toBe("45s");
    expect(formatDuration(5 * 60_000)).toBe("5m");
    expect(formatDuration(90 * 60_000)).toBe("1h 30m");
    expect(formatDuration(26 * 3600_000)).toBe("1d 2h");
    expect(formatDuration(48 * 3600_000)).toBe("2d");
  });
});
