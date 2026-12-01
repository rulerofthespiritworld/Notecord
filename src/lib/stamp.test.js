import { describe, expect, it } from "vitest";

import { formatStamp, safeStamp, sampleNoteFile } from "./stamp.js";

const date = new Date(2026, 11, 1, 16, 10, 41);

describe("formatStamp", () => {
  it("uses the default naming pattern", () => {
    expect(formatStamp("dd_mm_yyyy_hh_mm_ss", date)).toBe("01_12_2026_16_10_41");
  });

  it("supports compact timestamps", () => {
    expect(formatStamp("DDMMYYYY_HHmmss", date)).toBe("01122026_161041");
  });

  it("formats every token", () => {
    expect(formatStamp("YYYY yyyy YY yy DD dd MM HH mm ss", date)).toBe(
      "2026-2026-26-26-01-01-12-16-10-41"
    );
  });

  it("supports slash-separated display patterns", () => {
    expect(formatStamp("DD/mm/yyyy HH:mm:ss", date)).toBe("01-12-2026-16-10-41");
  });

  it("sanitizes characters", () => {
    expect(safeStamp("Café ☕")).toBe("Café");
    expect(safeStamp("a/b:c")).toBe("a-b-c");
  });
});

describe("sampleNoteFile", () => {
  it("shows a plain filename without a title prefix", () => {
    expect(sampleNoteFile("DDMMYYYY_HHmmss", date)).toBe("01122026_161041.md");
  });

  it("falls back for empty patterns", () => {
    expect(sampleNoteFile("", date)).toBe("note.md");
  });
});
