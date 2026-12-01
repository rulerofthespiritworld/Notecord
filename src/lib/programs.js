import { Effect } from "effect";

import { Backend, RETRY } from "./backend.js";
import { ValidationFailure } from "./errors.js";

/**
 * @param {string} text
 * @returns {Effect.Effect<string, ValidationFailure>}
 */
const requireContent = (text) => {
  const content = text.trim();
  if (!content) {
    return Effect.fail(new ValidationFailure({ message: "Write something before saving." }));
  }
  return Effect.succeed(content);
};

/**
 * @returns {Effect.Effect<import("./model.js").Notebook, import("./errors.js").BackendFailure | import("./errors.js").DecodeFailure>}
 */
export const loadNotebook = Effect.gen(function* () {
  const backend = yield* Backend;
  return yield* backend.bootstrap;
}).pipe(Effect.retry(RETRY));

/**
 * @param {string} text
 * @returns {Effect.Effect<import("./model.js").Note, import("./errors.js").BackendFailure | import("./errors.js").DecodeFailure | ValidationFailure>}
 */
export const createNote = (text) =>
  Effect.gen(function* () {
    const content = yield* requireContent(text);
    const backend = yield* Backend;
    return yield* backend.create(content);
  });

/**
 * @param {number} id
 * @param {string} text
 * @returns {Effect.Effect<import("./model.js").Note, import("./errors.js").BackendFailure | import("./errors.js").DecodeFailure | ValidationFailure>}
 */
export const updateNote = (id, text) =>
  Effect.gen(function* () {
    const content = yield* requireContent(text);
    const backend = yield* Backend;
    return yield* backend.update(id, content);
  });

/**
 * @param {string} text
 * @returns {Effect.Effect<string, import("./errors.js").BackendFailure | import("./errors.js").DecodeFailure>}
 */
export const preview = (text) =>
  Effect.gen(function* () {
    const backend = yield* Backend;
    return yield* backend.live(text);
  });
