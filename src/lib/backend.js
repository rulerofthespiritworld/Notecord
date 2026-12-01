import { invoke, isTauri } from "@tauri-apps/api/core";
import { Context, Duration, Effect, Layer, Schema, Schedule } from "effect";

import { BackendFailure, DecodeFailure } from "./errors.js";
import { NotebookSchema, NoteSchema } from "./model.js";

/**
 * @typedef {Object} BackendApi
 * @property {() => Effect.Effect<import("./model.js").Notebook, BackendFailure | DecodeFailure>} bootstrap
 * @property {(content: string) => Effect.Effect<import("./model.js").Note, BackendFailure | DecodeFailure>} create
 * @property {(id: number, content: string) => Effect.Effect<import("./model.js").Note, BackendFailure | DecodeFailure>} update
 * @property {(content: string) => Effect.Effect<string, BackendFailure | DecodeFailure>} live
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

/**
 * @param {Schema.Schema<unknown, unknown, never>} schema
 * @param {unknown} value
 */
const decode = (schema, value) =>
  Schema.decodeUnknownEffect(schema)(value).pipe(
    Effect.mapError((cause) => new DecodeFailure({ message: cause.message, cause }))
  );

/**
 * @param {string} command
 * @param {Record<string, unknown>} [args]
 * @returns {Effect.Effect<unknown, BackendFailure>}
 */
export const request = (command, args) =>
  Effect.tryPromise({
    try: () => invoke(command, args),
    catch: (cause) => toFailure(cause),
  }).pipe(
    Effect.timeout(TIMEOUT),
    Effect.catchTag("TimeoutError", () =>
      Effect.fail(
        new BackendFailure({
          code: "timeout",
          message: "Notecord did not answer in time.",
        })
      )
    )
  );

export const TauriBackend = Layer.succeed(Backend, {
  bootstrap: Effect.gen(function* () {
    const raw = yield* request("bootstrap");
    return yield* decode(NotebookSchema, raw);
  }),
  create: (content) =>
    Effect.gen(function* () {
      const raw = yield* request("create_note", { content });
      return yield* decode(NoteSchema, raw);
    }),
  update: (id, content) =>
    Effect.gen(function* () {
      const raw = yield* request("update_note", { id, content });
      return yield* decode(NoteSchema, raw);
    }),
  live: (content) =>
    Effect.gen(function* () {
      const raw = yield* request("render_live", { content });
      return yield* decode(Schema.String, raw);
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
  live: unavailable,
});

export const platformBackend = isTauri() ? TauriBackend : UnavailableBackend;
