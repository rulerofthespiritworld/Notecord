import { Show } from "solid-js";
import { Transition } from "solid-transition-group";

/**
 * @typedef {Object} BannerFailure
 * @property {string} message
 */

/**
 * @typedef {Object} ErrorBannerProps
 * @property {BannerFailure | null} failure
 * @property {(() => void) | null} [onRetry]
 * @property {() => void} onDismiss
 */

/**
 * @param {ErrorBannerProps} props
 */
export function ErrorBanner(props) {
  return (
    <Transition name="banner">
      <Show when={props.failure}>
        {(failure) => (
          <div class="error-banner" role="alert">
            <span class="error-message">{failure().message}</span>

            <Show when={props.onRetry}>
              {(retry) => (
                <button class="btn btn-ghost" type="button" onClick={retry()}>
                  Retry
                </button>
              )}
            </Show>

            <button class="btn btn-solid" type="button" onClick={props.onDismiss}>
              Dismiss
            </button>
          </div>
        )}
      </Show>
    </Transition>
  );
}
