import { onCleanup, onMount } from "solid-js";
import { Icon } from "solid-heroicons";
import { mapPin, trash } from "solid-heroicons/outline";

/**
 * @param {{ x: number, y: number, folder?: boolean, pinned?: boolean, onPin?: () => void, onDelete: () => void, onClose: () => void }} props
 */
export function ContextMenu(props) {
  let root;
  let firstButton;

  function dismiss(event) {
    if (!(event.target instanceof Node) || !root?.contains(event.target)) props.onClose();
  }

  function onKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      props.onClose();
    }
  }

  function choose(action) {
    action?.();
    props.onClose();
  }

  onMount(() => {
    firstButton?.focus();
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("scroll", props.onClose, true);
    document.addEventListener("keydown", onKeyDown);
  });

  onCleanup(() => {
    document.removeEventListener("pointerdown", dismiss, true);
    document.removeEventListener("scroll", props.onClose, true);
    document.removeEventListener("keydown", onKeyDown);
  });

  return (
    <div
      class="context-menu"
      ref={root}
      role="menu"
      aria-label={props.folder ? "Folder actions" : "Message actions"}
      style={{ left: `${props.x}px`, top: `${props.y}px` }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <Show when={!props.folder}>
        <button class="context-item" ref={firstButton} type="button" role="menuitem" onClick={() => choose(props.onPin)}>
          <Icon path={mapPin} class="icon" />
          {props.pinned ? "unpin message" : "pin message"}
        </button>
      </Show>
      <button
        class="context-item danger"
        type="button"
        role="menuitem"
        onClick={() => choose(props.onDelete)}
      >
        <Icon path={trash} class="icon" />
        {props.folder ? "delete folder" : "delete message"}
      </button>
    </div>
  );
}
