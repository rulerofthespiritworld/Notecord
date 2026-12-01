import { Effect } from "effect";

import { platformBackend } from "./backend.js";

/**
 * @param {Effect.Effect<any, any, any>} effect
 * @returns {Promise<{ ok: true, value: any } | { ok: false, error: any }>}
 */
export async function runResult(effect) {
  const settled = effect.pipe(
    Effect.match({
      onFailure: (error) => ({ ok: false, error }),
      onSuccess: (value) => ({ ok: true, value }),
    })
  );
  try {
    return await Effect.runPromise(Effect.provide(settled, platformBackend));
  } catch (error) {
    return { ok: false, error };
  }
}
