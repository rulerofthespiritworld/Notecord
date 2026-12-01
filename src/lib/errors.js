import { Data } from "effect";

/**
 * @typedef {Object} BackendFailureFields
 * @property {string} message
 * @property {string} code
 * @property {unknown} [cause]
 */

/**
 * @typedef {Object} DecodeFailureFields
 * @property {string} message
 * @property {unknown} [cause]
 */

/**
 * @typedef {Object} ValidationFailureFields
 * @property {string} message
 */

export class BackendFailure extends Data.TaggedError("BackendFailure") {}

export class DecodeFailure extends Data.TaggedError("DecodeFailure") {}

export class ValidationFailure extends Data.TaggedError("ValidationFailure") {}

/**
 * @param {unknown} error
 * @returns {string}
 */
export function failureMessage(error) {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    return String(error.message);
  }
  return "Something went wrong.";
}
