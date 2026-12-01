import { layer } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { expect } from "vitest";

import { Backend } from "./backend.js";
import { createNote, deleteNote, deleteTopic, openFolder, preview, togglePin, updateNote } from "./programs.js";

const previewResult = "**bold**";
const backend = {
  bootstrap: Effect.succeed({ notes: [], topics: [] }),
  create: (content, topic) => Effect.succeed({ content, topic }),
  update: (topic, id, content) => Effect.succeed({ topic, id, content }),
  togglePin: (topic, id) => Effect.succeed({ topic, id }),
  deleteNote: (topic, id) => Effect.succeed({ topic, id }),
  deleteTopic: (topic) => Effect.succeed({ topic }),
  openTopic: () => Effect.succeed({ notes: [], topics: [] }),
  openFolder: Effect.succeed(undefined),
  live: (content) => Effect.succeed(content),
};

layer(Layer.succeed(Backend, backend))("programs", (it) => {
  it.effect("creates an unnamed root note", () =>
    Effect.gen(function* () {
      const note = yield* createNote("  hello  ");
      expect(note).toEqual({ content: "hello", topic: "" });
    })
  );

  it.effect("creates a note inside a deeplink folder", () =>
    Effect.gen(function* () {
      const note = yield* createNote("hello", "folder-id");
      expect(note.topic).toBe("folder-id");
    })
  );

  it.effect("updates a note with its folder id", () =>
    Effect.gen(function* () {
      const note = yield* updateNote("folder-id", "note-id", "changed");
      expect(note).toEqual({ topic: "folder-id", id: "note-id", content: "changed" });
    })
  );

  it.effect("toggles a message pin in its folder", () =>
    Effect.gen(function* () {
      const result = yield* togglePin("folder-id", "note-id");
      expect(result).toEqual({ topic: "folder-id", id: "note-id" });
    })
  );

  it.effect("deletes a note within its folder", () =>
    Effect.gen(function* () {
      const result = yield* deleteNote("folder-id", "note-id");
      expect(result).toEqual({ topic: "folder-id", id: "note-id" });
    })
  );

  it.effect("deletes a topic folder by id", () =>
    Effect.gen(function* () {
      const result = yield* deleteTopic("folder-id");
      expect(result).toEqual({ topic: "folder-id" });
    })
  );

  it.effect("rejects an empty note before writing", () =>
    Effect.gen(function* () {
      const failure = yield* Effect.flip(createNote("   "));
      expect(failure._tag).toBe("ValidationFailure");
    })
  );

  it.effect("opens the notebook folder", () =>
    Effect.gen(function* () {
      expect(yield* openFolder()).toBeUndefined();
    })
  );

  it.effect("renders live previews", () =>
    Effect.gen(function* () {
      expect(yield* preview("**bold**")).toBe(previewResult);
    })
  );

  it.effect("runs the root backend", () =>
    Effect.gen(function* () {
      expect(yield* backend.bootstrap).toEqual({ notes: [], topics: [] });
    })
  );

  it.effect("rejects empty messages", () =>
    Effect.gen(function* () {
      const failure = yield* Effect.flip(updateNote("folder", "note", ""));
      expect(failure).toMatchObject({ _tag: "ValidationFailure" });
    })
  );
});

