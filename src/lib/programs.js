import { Effect } from "effect";

import { Backend, RETRY } from "./backend.js";
import { ValidationFailure } from "./errors.js";

const requireContent = (text) => {
  const content = text.trim();
  if (!content) {
    return Effect.fail(new ValidationFailure({ message: "Write something before saving." }));
  }
  return Effect.succeed(content);
};

export const loadNotebook = Effect.gen(function* () {
  const backend = yield* Backend;
  return yield* backend.bootstrap;
});

export const createNote = (text, topic = "", stamp = null) =>
  Effect.gen(function* () {
    const content = yield* requireContent(text);
    const backend = yield* Backend;
    return yield* backend.create(content, topic, stamp);
  });

export const updateNote = (topic, id, text) =>
  Effect.gen(function* () {
    const content = yield* requireContent(text);
    const backend = yield* Backend;
    return yield* backend.update(topic, id, content);
  });

export const togglePin = (topic, id) =>
  Effect.gen(function* () {
    const backend = yield* Backend;
    return yield* backend.togglePin(topic, id);
  });

export const deleteNote = (topic, id) =>
  Effect.gen(function* () {
    const backend = yield* Backend;
    return yield* backend.deleteNote(topic, id);
  });

export const deleteTopic = (topic) =>
  Effect.gen(function* () {
    const backend = yield* Backend;
    return yield* backend.deleteTopic(topic);
  });

export const openTopic = (name) =>
  Effect.gen(function* () {
    const backend = yield* Backend;
    return yield* backend.openTopic(name);
  });

export const topicNotes = (topic) =>
  Effect.gen(function* () {
    const backend = yield* Backend;
    return yield* backend.topicNotes(topic);
  });

export const saveSettings = (input) =>
  Effect.gen(function* () {
    const folder = input.folder.trim();
    const dateFormat = input.dateFormat.trim();
    if (!folder) return Effect.fail(new ValidationFailure({ message: "Give your notebook a folder name." }));
    if (!dateFormat) return Effect.fail(new ValidationFailure({ message: "Choose a date format." }));
    const backend = yield* Backend;
    return yield* backend.saveSettings({
      location: input.location.trim(),
      folder,
      dateFormat,
    });
  });

export const openFolder = () =>
  Effect.gen(function* () {
    const backend = yield* Backend;
    return yield* backend.openFolder;
  });

export const preview = (text) =>
  Effect.gen(function* () {
    const backend = yield* Backend;
    return yield* backend.live(text);
  });
