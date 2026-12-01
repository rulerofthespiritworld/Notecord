import { invoke, isTauri } from "@tauri-apps/api/core";
import { Context, Duration, Effect, Layer, Schema, Schedule } from "effect";

import { BackendFailure, DecodeFailure } from "./errors.js";
import { NotebookSchema, NoteSchema } from "./model.js";

/**
 * @typedef {Object} SettingsInput
 * @property {string} location
 * @property {string} folder
 * @property {string} dateFormat
 */

/**
 * @typedef {Object} BackendApi
 * @property {() => Effect.Effect<import("./model.js").Notebook, BackendFailure | DecodeFailure>} bootstrap
 * @property {(content: string, topic: string, stamp: string | null) => Effect.Effect<import("./model.js").Note, BackendFailure | DecodeFailure>} create
 * @property {(topic: string, id: string, content: string) => Effect.Effect<import("./model.js").Note, BackendFailure | DecodeFailure>} update
 * @property {(topic: string, id: string) => Effect.Effect<import("./model.js").Notebook, BackendFailure | DecodeFailure>} togglePin
 * @property {(topic: string, id: string) => Effect.Effect<void, BackendFailure>} deleteNote
 * @property {(topic: string) => Effect.Effect<import("./model.js").Notebook, BackendFailure | DecodeFailure>} deleteTopic
 * @property {(name: string) => Effect.Effect<import("./model.js").Notebook, BackendFailure | DecodeFailure>} openTopic
 * @property {(topic: string) => Effect.Effect<import("./model.js").Note[], BackendFailure | DecodeFailure>} topicNotes
 * @property {(input: SettingsInput) => Effect.Effect<import("./model.js").Notebook, BackendFailure | DecodeFailure>} saveSettings
 * @property {(content: string) => Effect.Effect<string, BackendFailure | DecodeFailure>} live
 * @property {Effect.Effect<void, BackendFailure>} openFolder
 */

export class Backend extends Context.Service()("Backend") {}

const TIMEOUT = Duration.seconds(20);

export const RETRY = {
  schedule: Schedule.exponential(Duration.millis(90)),
  times: 2,
  while: (error) => error._tag === "BackendFailure",
};

/**
 * @param {unknown} cause
 * @returns {BackendFailure}
 */
export function toFailure(cause) {
  if (cause instanceof BackendFailure) return cause;
  if (typeof cause === "string") {
    return new BackendFailure({ code: "backend", message: cause, cause });
  }
  if (cause && typeof cause === "object") {
    const code = "code" in cause && typeof cause.code === "string" ? cause.code : "backend";
    const message =
      "message" in cause && typeof cause.message === "string"
        ? cause.message
        : "The local backend returned an error.";
    return new BackendFailure({ code, message, cause });
  }
  return new BackendFailure({
    code: "backend",
    message: "The local backend returned an error.",
    cause,
  });
}

function timeoutFailure() {
  return new BackendFailure({
    code: "timeout",
    message: "Notecord did not answer in time.",
  });
}

const decode = (schema, value) =>
  Schema.decodeUnknownEffect(schema)(value).pipe(
    Effect.mapError((cause) => new DecodeFailure({ message: cause.message, cause }))
  );

export const request = (command, args) =>
  Effect.tryPromise({
    try: () => invoke(command, args),
    catch: (cause) => toFailure(cause),
  }).pipe(
    Effect.catchDefect((cause) => Effect.fail(toFailure(cause))),
  Effect.timeout(TIMEOUT),
    Effect.catchTag("TimeoutError", () => Effect.fail(timeoutFailure()))
  );

function call(command, args) {
  return Effect.gen(function* () {
    const raw = yield* request(command, args);
    return yield* decode(NotebookSchema, raw);
  });
}

export const TauriBackend = Layer.succeed(Backend, {
  bootstrap: call("bootstrap"),
  create: (content, topic, stamp) =>
    Effect.gen(function* () {
      const raw = yield* request("create_note", { content, topic, stamp });
      return yield* decode(NoteSchema, raw);
    }),
  update: (topic, id, content) =>
    Effect.gen(function* () {
      const raw = yield* request("update_note", { topic, id, content });
      return yield* decode(NoteSchema, raw);
    }),
  togglePin: (topic, id) => call("toggle_pin", { topic, id }),
  deleteNote: (topic, id) =>
    Effect.gen(function* () {
      yield* request("delete_note", { topic, id });
    }),
  deleteTopic: (topic) => call("delete_topic", { topic }),
  openTopic: (name) => call("open_topic", { name }),
  topicNotes: (topic) =>
    Effect.gen(function* () {
      const raw = yield* request("topic_notes", { topic });
      return yield* decode(Schema.Array(NoteSchema), raw);
    }),
  saveSettings: (input) =>
    Effect.gen(function* () {
      const raw = yield* request("save_settings", {
        location: input.location,
        folder: input.folder,
        dateFormat: input.dateFormat,
      });
      return yield* decode(NotebookSchema, raw);
    }),
  live: (content) =>
    Effect.gen(function* () {
      const raw = yield* request("render_live", { content });
      return yield* decode(Schema.String, raw);
    }),
  openFolder: Effect.gen(function* () {
    yield* request("open_folder");
  }),
});

const unavailable = () =>
  Effect.fail(
    new BackendFailure({
      code: "unavailable",
      message: "Open this notebook in the Notecord desktop app.",
    })
  );

export const UnavailableBackend = Layer.succeed(Backend, {
  bootstrap: unavailable(),
  create: unavailable,
  update: unavailable,
  togglePin: unavailable,
  deleteNote: unavailable,
  deleteTopic: unavailable,
  openTopic: unavailable,
  topicNotes: unavailable,
  saveSettings: unavailable,
  live: unavailable,
  openFolder: unavailable,
});

export const platformBackend = isTauri() ? TauriBackend : UnavailableBackend;
