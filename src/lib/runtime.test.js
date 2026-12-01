import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import { loadNotebook, preview } from "./programs.js";
import { runResult } from "./runtime.js";

describe("runResult", () => {
  it("reports failures as values", async () => {
    const outcome = await runResult(preview("hello"));
    expect(outcome.ok).toBe(false);
    expect(outcome.error._tag).toBe("BackendFailure");
    expect(outcome.error.code).toBe("unavailable");
  });

  it("reports an unavailable notebook", async () => {
    const outcome = await runResult(loadNotebook);
    expect(outcome.ok).toBe(false);
    expect(outcome.error.code).toBe("unavailable");
  });

  it("captures defects", async () => {
    const outcome = await runResult(Effect.die(new Error("boom")));
    expect(outcome.ok).toBe(false);
  });
});
