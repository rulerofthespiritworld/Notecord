import { describe, expect, it } from "vitest";

import { replyDraft } from "./reply.js";

describe("replyDraft", () => {
  it("quotes the message in markdown", () => {
    expect(replyDraft({ content: "hello" })).toBe("> hello\n\n");
  });

  it("quotes every line", () => {
    expect(replyDraft({ content: "first\nsecond" })).toBe("> first\n> second\n\n");
  });

  it("keeps the current draft after the quote", () => {
    expect(replyDraft({ content: "hello" }, "my reply")).toBe("> hello\n\nmy reply");
  });

  it("trims trailing whitespace", () => {
    expect(replyDraft({ content: "hello  \n" })).toBe("> hello\n\n");
  });
});
