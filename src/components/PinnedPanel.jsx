import { For, onCleanup, onMount, Show } from "solid-js";
import { Icon } from "solid-heroicons";
import { mapPin } from "solid-heroicons/solid-mini";
import { xMark } from "solid-heroicons/outline";

import { clock, parseDate } from "../lib/format.js";

function excerpt(note) {
  const text = note.body.replace(/\s+/g, " ").trim();
  if (!text) return "empty message";
  return text.length > 160 ? `${text.slice(0, 159).trimEnd()}…` : text;
}

/**
 * @param {{ open: boolean, notes: import("../lib/model.js").Note[], onClose: () => void, onSelect: (note: import("../lib/model.js").Note) => void, onUnpin: (note: import("../lib/model.js").Note) => void }} props
 */
export function PinnedPanel(props) {
  let root;

  function dismiss(event) {
    if (!props.open) return;
    if (event.target instanceof Element && event.target.closest(".topbar-pin")) return;
    if (event.target instanceof Node && root?.contains(event.target)) return;
    props.onClose();
  }

  function onKeyDown(event) {
    if (props.open && event.key === "Escape") {
      event.preventDefault();
      props.onClose();
    }
  }

  onMount(() => {
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", onKeyDown);
  });

  onCleanup(() => {
    document.removeEventListener("pointerdown", dismiss, true);
    document.removeEventListener("keydown", onKeyDown);
  });

  return (
    <Show when={props.open}>
      <section class="pinned-panel" ref={root} aria-label="Pinned messages">
        <header class="pinned-head">
          <h2 class="pinned-title">
            <Icon path={mapPin} class="icon" />
            pinned messages
            <span class="pinned-total">{props.notes.length}</span>
          </h2>
          <button class="icon-btn" type="button" aria-label="Close pinned messages" onClick={props.onClose}>
            <Icon path={xMark} class="icon" />
          </button>
        </header>
        <Show
          when={props.notes.length > 0}
          fallback={<p class="pinned-empty">no pinned messages in this folder</p>}
        >
          <div class="pinned-list">
            <For each={props.notes}>
              {(note) => (
                <div class="pinned-item">
                  <button class="pinned-open" type="button" onClick={() => props.onSelect(note)}>
                    <time class="pinned-time">{clock(parseDate(note.createdAt))}</time>
                    <span class="pinned-excerpt">{excerpt(note)}</span>
                  </button>
                  <button
                    class="icon-btn pinned-unpin"
                    type="button"
                    aria-label={`Unpin ${note.id}`}
                    onClick={() => props.onUnpin(note)}
                  >
                    <Icon path={mapPin} class="icon" />
                  </button>
                </div>
              )}
            </For>
          </div>
        </Show>
      </section>
    </Show>
  );
}
