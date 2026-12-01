import { For, Show } from "solid-js";
import { Icon } from "solid-heroicons";
import { mapPin, pencilSquare, trash } from "solid-heroicons/solid-mini";

import { clock, fullStamp, parseDate } from "../lib/format.js";
import { NoteEditor } from "./NoteEditor.jsx";
import { NoteText } from "./NoteText.jsx";

/**
 * @typedef {Object} NoteProps
 * @property {import("../lib/model.js").Note} note
 * @property {boolean} editing
 * @property {boolean} busy
 * @property {() => void} onEdit
 * @property {() => void} onCancel
 * @property {(content: string) => void} onSave
 * @property {() => void} [onPin]
 * @property {() => void} [onDelete]
 * @property {(event: MouseEvent) => void} [onContextMenu]
 * @property {(target: string, event: MouseEvent) => void} [onFolderContextMenu]
 * @property {(target: string) => void} [onOpenLink]
 */

/**
 * @param {NoteProps} props
 */
export function Note(props) {
  const createdAt = () => parseDate(props.note.createdAt);

  function context(event) {
    if (props.editing) return;
    event.preventDefault();
    const anchor = event.target instanceof Element ? event.target.closest("a.wikilink") : null;
    if (anchor) {
      const target = anchor.dataset.note ?? "";
      if (target) props.onFolderContextMenu?.(target, event);
      return;
    }
    props.onContextMenu?.(event);
  }

  return (
    <article
      class="message"
      classList={{ editing: props.editing }}
      data-note-id={props.note.id}
      data-note-topic={props.note.topic}
      onContextMenu={context}
    >
      <header class="message-head">
        <div class="avatar" style={{ background: props.note.author.gradient }}>
          {props.note.author.name[0]}
        </div>

        <time
          class="time"
          datetime={props.note.createdAt}
          title={`${fullStamp(createdAt())} · ${props.note.file}`}
        >
          {clock(createdAt())}
        </time>

        <Show when={props.note.tags.length > 0}>
          <div class="tags">
            <For each={props.note.tags}>{(tag) => <span class="tag">#{tag}</span>}</For>
          </div>
        </Show>

        <Show when={!props.editing}>
          <div class="message-actions">
            <button
              class="edit-btn pin-btn"
              classList={{ pinned: props.note.pinned }}
              type="button"
              title={props.note.pinned ? "Unpin message" : "Pin message"}
              aria-label={props.note.pinned ? "Unpin message" : "Pin message"}
              onClick={props.onPin}
            >
              <Icon path={mapPin} class="icon" />
            </button>
            <button
              class="edit-btn"
              type="button"
              title="Edit note"
              aria-label="Edit note"
              onClick={props.onEdit}
            >
              <Icon path={pencilSquare} class="icon" />
            </button>
            <button
              class="edit-btn delete-btn"
              type="button"
              title="Delete note"
              aria-label="Delete note"
              onClick={props.onDelete}
            >
              <Icon path={trash} class="icon" />
            </button>
          </div>
        </Show>
      </header>

      <Show
        when={props.editing}
        fallback={
          <NoteText
            html={props.note.html}
            onOpenLink={props.onOpenLink}
            onFolderContextMenu={props.onFolderContextMenu}
          />
        }
      >
        <NoteEditor
          content={props.note.content}
          busy={props.busy}
          onCancel={props.onCancel}
          onSave={props.onSave}
        />
      </Show>
    </article>
  );
}
