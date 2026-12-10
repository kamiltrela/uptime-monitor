import { describe, expect, it } from "vitest";
import { evaluate } from "../src/lib/incidents";

const ok = { ok: true, error: null, statusCode: 200 };
const fail = (error = "ECONNREFUSED") => ({ ok: false, error, statusCode: null });

describe("evaluate", () => {
  it("does nothing with no checks", () => {
    expect(evaluate([], false, 3)).toEqual({ type: "none" });
  });

  it("does not open an incident before the threshold is reached", () => {
    expect(evaluate([fail(), fail()], false, 3)).toEqual({ type: "none" });
  });

  it("opens an incident after N consecutive failures, using the latest cause", () => {
    expect(evaluate([fail("Timed out"), fail(), fail()], false, 3)).toEqual({
      type: "open",
      cause: "Timed out",
    });
  });

  it("does not open when a success breaks the streak", () => {
    expect(evaluate([fail(), ok, fail()], false, 3)).toEqual({ type: "none" });
  });

  it("does not open a second incident while one is open", () => {
    expect(evaluate([fail(), fail(), fail()], true, 3)).toEqual({ type: "none" });
  });

  it("resolves an open incident on the first success", () => {
    expect(evaluate([ok, fail(), fail()], true, 3)).toEqual({ type: "resolve" });
  });

  it("falls back to the HTTP status when there is no error message", () => {
    expect(evaluate([{ ok: false, error: null, statusCode: 503 }], false, 1)).toEqual({
      type: "open",
      cause: "Unexpected HTTP 503",
    });
  });
});
