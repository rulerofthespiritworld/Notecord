import { Effect } from "effect";
import { beforeEach, describe, expect, it, vi } from "vitest";

const tauri = vi.hoisted(() => ({ invoke: vi.fn(), isTauri: () => true }));
vi.mock("@tauri-apps/api/core", () => tauri);
const { Backend, TauriBackend, request, toFailure } = await import("./backend.js");

const notebook = {
  author: { name: "Notecord", gradient: "linear-gradient(#000, #111)" },
  settings: {
    location: "/home/me/Documents",
    folder: "Notecord",
    dateFormat: "dd_mm_yyyy_hh_mm_ss",
    root: "/home/me/Documents/Notecord",
  },
  topics: [],
  notes: [],
};

const run = (program) => Effect.runPromise(Effect.provide(program, TauriBackend));

beforeEach(() => tauri.invoke.mockReset());

describe("request", () => {
  it("turns command errors into backend failures", () => {
    const result = toFailure({ code: "locked", message: "busy" });
    expect(result.code).toBe("locked");
    expect(result.message).toBe("busy");
  });

  it("returns command results", async () => {
    tauri.invoke.mockResolvedValue("ok");
    await expect(Effect.runPromise(request("bootstrap"))).resolves.toBe("ok");
  });
});

describe("backend", () => {
  it("exports a typed backend", async () => {
    tauri.invoke.mockResolvedValue(notebook);
    await expect(run(Backend.use((backend) => backend.bootstrap))).resolves.toEqual(notebook);
  });

  it("exposes topic workflows", async () => {
    tauri.invoke.mockResolvedValue(notebook);
    await expect(run(Backend.use((backend) => backend.openTopic("Notes")))).resolves.toEqual(notebook);
  });
});
