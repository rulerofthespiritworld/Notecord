import { Icon } from "solid-heroicons";
import { mapPin, paperAirplane } from "solid-heroicons/solid-mini";
import { cog_6Tooth } from "solid-heroicons/outline";
import { createEffect } from "solid-js";

/**
 * @typedef {Object} ComposerProps
 * @property {string} value
 * @property {boolean} busy
 * @property {(value: string) => void} onInput
 * @property {(value: string) => void} onSubmit
 * @property {() => void} [onSettings]
 * @property {() => void} [onPins]
 * @property {boolean} [pinsOpen]
 * @property {string} [placeholder]
 */

/**
 * @param {ComposerProps} props
 */
export function Composer(props) {
  let textarea;

  function resize() {
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
  }

  function submit(event) {
    event.preventDefault();
    const content = props.value.trim();
    if (!content || props.busy) return;
    props.onSubmit(content);
  }

  function onKeyDown(event) {
    if (event.key !== "Enter" || event.shiftKey) return;
    submit(event);
  }

  function onInput(event) {
    props.onInput(event.currentTarget.value);
    resize();
  }

  createEffect(() => {
    props.value;
    resize();
  });


  return (
    <form class="composer" onSubmit={submit}>
      <div class="input-shell">
        <textarea
          ref={textarea}
          class="input"
          rows="1"
          placeholder={props.placeholder ?? "whats on your mind..."}
          value={props.value}
          spellcheck={false}
          onInput={onInput}
          onKeyDown={onKeyDown}
        />

        <button
          class="send composer-settings"
          type="button"
          title="Settings"
          aria-label="Settings"
          onClick={props.onSettings}
        >
          <Icon path={cog_6Tooth} class="icon send-icon" />
        </button>

        <button
          class="send composer-pin"
          classList={{ active: props.pinsOpen }}
          type="button"
          title="Pinned messages"
          aria-label="Open pinned messages"
          onClick={props.onPins}
        >
          <Icon path={mapPin} class="icon send-icon" />
        </button>

        <button
          class="send"
          classList={{ active: props.value.trim().length > 0 }}
          type="submit"
          title="Send"
          aria-label="Send note"
          disabled={props.value.trim().length === 0 || props.busy}
        >
          <Icon path={paperAirplane} class="icon send-icon" />
        </button>
      </div>
    </form>
  );
}
