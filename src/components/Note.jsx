import { For, Show } from "solid-js";
import { Icon } from "solid-heroicons";
import { pencilSquare } from "solid-heroicons/solid-mini";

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
 * @property {(target: string) => void} [onOpenLink]
 */

/**
 * @param {NoteProps} props
 */
export function Note(props) {
  const createdAt = () => parseDate(props.note.createdAt);

  return (
    <article class="message" classList={{ editing: props.editing }}>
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
          <button
            class="edit-btn"
            type="button"
            title="Edit note"
            aria-label="Edit note"
            onClick={props.onEdit}
          >
            <Icon path={pencilSquare} class="icon" />
          </button>
        </Show>
      </header>

      <Show
        when={props.editing}
        fallback={<NoteText html={props.note.html} onOpenLink={props.onOpenLink} />}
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
