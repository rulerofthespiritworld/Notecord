import { Show } from "solid-js";
import { Icon } from "solid-heroicons";
import { arrowLeft } from "solid-heroicons/outline";
import { mapPin } from "solid-heroicons/solid-mini";

/**
 * @param {{ open: boolean, root?: boolean, topic?: string, stamp?: string, pinCount?: number, pinsOpen?: boolean, onBack?: () => void, onPins?: () => void, onContextMenu?: (event: MouseEvent) => void }} props
 */
export function TopicBar(props) {
  function context(event) {
    if (props.root) return;
    if (event.target instanceof Element && event.target.closest(".topic-back")) return;
    event.preventDefault();
    props.onContextMenu?.(event);
  }

  return (
    <Show when={props.open}>
      <header class="topic-bar" onContextMenu={context}>
        <div class="topic-left">
          <Show when={!props.root}>
            <button class="topic-back" type="button" onClick={props.onBack} aria-label="Back to notes">
              <Icon path={arrowLeft} class="icon" />
            </button>
          </Show>
          <span class="topic-name">{props.root ? "notecord" : `#${props.topic}`}</span>
        </div>
        <div class="topic-right">
          <Show when={!props.root}>
            <time class="topic-stamp">{props.stamp}</time>
          </Show>
          <button
            class="icon-btn topbar-pin"
            classList={{ active: props.pinsOpen }}
            type="button"
            title="Pinned messages"
            aria-label="Pinned messages"
            aria-pressed={props.pinsOpen}
            onClick={props.onPins}
          >
            <Icon path={mapPin} class="icon" />
            <Show when={props.pinCount > 0}>
              <span class="pin-count">{props.pinCount}</span>
            </Show>
          </button>
        </div>
      </header>
    </Show>
  );
}
