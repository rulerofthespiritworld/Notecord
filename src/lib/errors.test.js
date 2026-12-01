import { describe, expect, it } from "vitest";

import { BackendFailure, failureMessage } from "./errors.js";

describe("failureMessage", () => {
  it("reads backend failures", () => {
    const failure = new BackendFailure({ code: "offline", message: "no backend" });
    expect(failureMessage(failure)).toBe("no backend");
  });

  it("reads plain errors", () => {
    expect(failureMessage(new Error("boom"))).toBe("boom");
  });

  it("reads message fields", () => {
    expect(failureMessage({ message: "structured" })).toBe("structured");
  });

  it("falls back for unknown values", () => {
    expect(failureMessage(null)).toContain("Something went wrong");
    expect(failureMessage(42)).toContain("Something went wrong");
  });
});
