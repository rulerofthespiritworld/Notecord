import { Show } from "solid-js";
import { Icon } from "solid-heroicons";
import { arrowLeft } from "solid-heroicons/outline";
/**
/**
 * @param {{ open: boolean, topic?: string, stamp?: string, onBack?: () => void }} props
 */
export function TopicBar(props) {
  return (
    <Show when={props.open}>
      <header class="topic-bar">
        <div class="topic-left">
          <button class="topic-back" type="button" onClick={props.onBack} aria-label="Back to notes">
            <Icon path={arrowLeft} class="icon" />
          </button>
          <span class="topic-name">#{props.topic}</span>
        </div>
        <time class="topic-stamp">
          {props.stamp}
        </time>
      </header>
    </Show>
  );
}
