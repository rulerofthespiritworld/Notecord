import { it as effectIt, layer } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { beforeEach, expect } from "vitest";

import { Backend } from "./backend.js";
import { BackendFailure } from "./errors.js";
import { createNote, loadNotebook, preview, updateNote } from "./programs.js";

const AUTHOR = { name: "Notecord", gradient: "linear-gradient(#000, #111)" };

const note = (overrides = {}) => ({
  id: 1,
  content: "hello",
  body: "hello",
  tags: [],
  html: "<p>hello</p>",
  createdAt: "2026-01-02T03:04:00.000Z",
  author: AUTHOR,
  ...overrides,
});

const notebook = { author: AUTHOR, notes: [note()] };

const calls = { create: [], update: [], live: [] };

const backend = {
  bootstrap: Effect.succeed(notebook),
  create: (content) => {
    calls.create.push(content);
    return Effect.succeed(note({ id: 9, content }));
  },
  update: (id, content) => {
    calls.update.push({ id, content });
    return Effect.succeed(note({ id, content }));
  },
  live: (content) => {
    calls.live.push(content);
    return Effect.succeed(`<p>${content}</p>`);
  },
};

const TestLayer = Layer.succeed(Backend, backend);

beforeEach(() => {
  calls.create = [];
  calls.update = [];
  calls.live = [];
});

layer(TestLayer)("programs", (it) => {
  it.effect("loads the notebook", () =>
    Effect.gen(function* () {
      const result = yield* loadNotebook;
      expect(result.notes).toHaveLength(1);
    })
  );

  it.effect("trims note content before creating", () =>
    Effect.gen(function* () {
      const created = yield* createNote("  hello  ");
      expect(created.content).toBe("hello");
      expect(calls.create.at(-1)).toBe("hello");
    })
  );

  it.effect("rejects empty notes", () =>
    Effect.gen(function* () {
      const failure = yield* Effect.flip(createNote("   "));
      expect(failure._tag).toBe("ValidationFailure");
      expect(calls.create).toHaveLength(0);
    })
  );

  it.effect("rejects empty edits", () =>
    Effect.gen(function* () {
      const failure = yield* Effect.flip(updateNote(1, "\n"));
      expect(failure._tag).toBe("ValidationFailure");
    })
  );

  it.effect("updates notes with their id", () =>
    Effect.gen(function* () {
      const updated = yield* updateNote(7, "changed");
      expect(updated.id).toBe(7);
      expect(calls.update.at(-1)).toEqual({ id: 7, content: "changed" });
    })
  );

  it.effect("renders previews", () =>
    Effect.gen(function* () {
      const html = yield* preview("**bold**");
      expect(html).toBe("<p>**bold**</p>");
      expect(calls.live.at(-1)).toBe("**bold**");
    })
  );
});

let attempts = 0;

const flakyBackend = {
  ...backend,
  bootstrap: Effect.suspend(() => {
    attempts += 1;
    if (attempts < 3) {
      return Effect.fail(
        new BackendFailure({ code: "offline", message: "temporary failure" })
      );
    }
    return Effect.succeed(notebook);
  }),
};

const FlakyLayer = Layer.succeed(Backend, flakyBackend);

effectIt.live("retries transient failures", () =>
  Effect.gen(function* () {
    const result = yield* Effect.provide(loadNotebook, FlakyLayer);
    expect(result.notes).toHaveLength(1);
    expect(attempts).toBe(3);
  })
);
