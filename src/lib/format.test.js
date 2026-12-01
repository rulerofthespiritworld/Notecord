import { describe, expect, it } from "vitest";

import { clock, fullStamp, parseDate, shortStamp } from "./format.js";

describe("clock", () => {
  it("pads hours and minutes", () => {
    expect(clock(new Date(2026, 0, 2, 3, 4))).toBe("03:04");
  });

  it("uses 24 hour time", () => {
    expect(clock(new Date(2026, 0, 2, 23, 59))).toBe("23:59");
  });
});

describe("fullStamp", () => {
  it("includes the date and time", () => {
    const stamp = fullStamp(new Date(2026, 0, 2, 3, 4));
    expect(stamp).toContain("January");
    expect(stamp).toContain("2026");
    expect(stamp).toContain("at 03:04");
  });

  it("includes the weekday", () => {
    const stamp = fullStamp(new Date(2026, 0, 2, 3, 4));
    expect(stamp.split(",")[0]).not.toBe("");
  });
});

describe("shortStamp", () => {
  it("includes the date and time", () => {
    const stamp = shortStamp(new Date(2026, 0, 2, 3, 4));
    expect(stamp).toContain("2026");
    expect(stamp).toContain("03:04");
  });
});

describe("parseDate", () => {
  it("parses ISO timestamps", () => {
    expect(parseDate("2026-01-02T03:04:00.000Z").getUTCFullYear()).toBe(2026);
  });

  it("falls back to the epoch", () => {
    expect(parseDate("nope").getTime()).toBe(0);
  });
});
