import { Effect } from "effect";
import { beforeEach, describe, expect, it, vi } from "vitest";

const tauri = vi.hoisted(() => ({
  invoke: vi.fn(),
  isTauri: () => true,
}));

vi.mock("@tauri-apps/api/core", () => tauri);

const { Backend, TauriBackend, request, toFailure } = await import("./backend.js");

const AUTHOR = { name: "Notecord", gradient: "linear-gradient(#000, #111)" };

const NOTE = {
  id: 4,
  content: "hello",
  body: "hello",
  tags: [],
  html: "<p>hello</p>",
  createdAt: "2026-01-02T03:04:00.000Z",
  author: AUTHOR,
};

const NOTEBOOK = { author: AUTHOR, notes: [NOTE] };

const run = (program) => Effect.runPromise(Effect.provide(program, TauriBackend));

beforeEach(() => {
  tauri.invoke.mockReset();
});

describe("toFailure", () => {
  it("keeps backend failures", () => {
    const failure = toFailure(new Error("nope"));
    expect(failure._tag).toBe("BackendFailure");
    expect(failure.code).toBe("backend");
    expect(failure.message).toBe("nope");
  });

  it("reads tauri error payloads", () => {
    const failure = toFailure({ code: "not_found", message: "missing" });
    expect(failure.code).toBe("not_found");
    expect(failure.message).toBe("missing");
  });

  it("reads string errors", () => {
    const failure = toFailure("offline");
    expect(failure.message).toBe("offline");
  });

  it("falls back for unknown errors", () => {
    const failure = toFailure(undefined);
    expect(failure.code).toBe("backend");
    expect(failure.message).toContain("returned an error");
  });
});

describe("request", () => {
  it("calls the command", async () => {
    tauri.invoke.mockResolvedValue("ok");
    await expect(Effect.runPromise(request("bootstrap"))).resolves.toBe("ok");
    expect(tauri.invoke).toHaveBeenCalledWith("bootstrap", undefined);
  });

  it("maps rejections", async () => {
    tauri.invoke.mockRejectedValue({ code: "locked", message: "busy" });
    const failure = await Effect.runPromise(Effect.flip(request("bootstrap")));
    expect(failure._tag).toBe("BackendFailure");
    expect(failure.code).toBe("locked");
  });
});

describe("TauriBackend", () => {
  it("loads and decodes the notebook", async () => {
    tauri.invoke.mockResolvedValue(NOTEBOOK);
    const notebook = await run(Backend.use((backend) => backend.bootstrap));
    expect(notebook.notes).toHaveLength(1);
    expect(notebook.notes[0].content).toBe("hello");
  });

  it("rejects malformed notebooks", async () => {
    tauri.invoke.mockResolvedValue({ notes: "nope" });
    const failure = await Effect.runPromise(
      Effect.flip(Effect.provide(Backend.use((backend) => backend.bootstrap), TauriBackend))
    );
    expect(failure._tag).toBe("DecodeFailure");
  });

  it("creates notes with the trimmed payload", async () => {
    tauri.invoke.mockResolvedValue(NOTE);
    const note = await run(Backend.use((backend) => backend.create("hello")));
    expect(note.id).toBe(4);
    expect(tauri.invoke).toHaveBeenCalledWith("create_note", { content: "hello" });
  });

  it("updates notes", async () => {
    tauri.invoke.mockResolvedValue(NOTE);
    const note = await run(Backend.use((backend) => backend.update(4, "hello")));
    expect(note.content).toBe("hello");
    expect(tauri.invoke).toHaveBeenCalledWith("update_note", { id: 4, content: "hello" });
  });

  it("renders live previews", async () => {
    tauri.invoke.mockResolvedValue("<p>hi</p>");
    const html = await run(Backend.use((backend) => backend.live("hi")));
    expect(html).toBe("<p>hi</p>");
  });

  it("rejects malformed previews", async () => {
    tauri.invoke.mockResolvedValue(42);
    const failure = await Effect.runPromise(
      Effect.flip(Effect.provide(Backend.use((backend) => backend.live("hi")), TauriBackend))
    );
    expect(failure._tag).toBe("DecodeFailure");
  });
});
