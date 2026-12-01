import { createEffect, createSignal, Show } from "solid-js";
import { Icon } from "solid-heroicons";
import { arrowTopRightOnSquare, xMark } from "solid-heroicons/outline";

import { sampleNoteFile } from "../lib/stamp.js";

/**
 * @typedef {Object} SettingsDialogProps
 * @property {boolean} open
 * @property {import("../lib/model.js").Settings | null} settings
 * @property {boolean} busy
 * @property {() => void} onClose
 * @property {(input: import("../lib/backend.js").SettingsInput) => Promise<boolean>} onSave
 * @property {() => Promise<boolean>} onReveal
 */

/**
 * @param {SettingsDialogProps} props
 */
export function SettingsDialog(props) {
  const [location, setLocation] = createSignal("");
  const [folder, setFolder] = createSignal("");
  const [dateFormat, setDateFormat] = createSignal("");
  const [error, setError] = createSignal("");

  createEffect(() => {
    if (!props.open || !props.settings) return;
    setLocation(props.settings.location);
    setFolder(props.settings.folder);
    setDateFormat(props.settings.dateFormat);
    setError("");
  });

  const preview = () => sampleNoteFile(dateFormat() || "dd_mm_yyyy_hh_mm_ss");
  const valid = () => folder().trim().length > 0 && dateFormat().trim().length > 0;

  async function save(event) {
    event.preventDefault();
    if (!valid() || props.busy) return;
    setError("");
    const saved = await props.onSave({
      location: location(),
      folder: folder(),
      dateFormat: dateFormat(),
    });
    if (!saved) setError("The notebook settings could not be saved.");
  }

  async function reveal() {
    const opened = await props.onReveal();
    if (opened === false) setError("The notebook folder could not be opened.");
  }

  function close() {
    if (props.busy) return;
    props.onClose();
  }

  function onKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  }

  return (
    <Show when={props.open}>
      <div class="modal-scrim" onClick={close}>
        <form
          class="modal"
          role="dialog"
          aria-modal="true"
          aria-label="Settings"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={onKeyDown}
          onSubmit={save}
        >
          <header class="modal-head">
            <div>
              <h2 class="modal-title">settings</h2>
              <p class="modal-subtitle">notes are plain markdown files on your machine.</p>
            </div>
            <button
              class="icon-btn"
              type="button"
              aria-label="Close settings"
              onClick={close}
            >
              <Icon path={xMark} class="icon" />
            </button>
          </header>

          <label class="field">
            <span class="field-label">folder name</span>
            <input
              class="field-input"
              value={folder()}
              aria-label="Notebook folder"
              spellcheck={false}
              onInput={(event) => setFolder(event.currentTarget.value)}
            />
          </label>

          <label class="field">
            <span class="field-label">location</span>
            <input
              class="field-input"
              value={location()}
              aria-label="Notebook location"
              spellcheck={false}
              onInput={(event) => setLocation(event.currentTarget.value)}
            />
            <span class="field-hint">
              empty uses your documents folder. existing notes are not moved.
            </span>
          </label>

          <label class="field">
            <span class="field-label">date format</span>
            <input
              class="field-input"
              value={dateFormat()}
              aria-label="Date format"
              spellcheck={false}
              onInput={(event) => setDateFormat(event.currentTarget.value)}
            />
            <span class="field-hint">
              tokens: YYYY YY MM DD HH mm ss · display format. Files use dd_mm_yyyy_hh_mm_ss · <code>01_12_2026_16_10_41.md</code>
            </span>
          </label>

          <div class="settings-path">
            <span class="field-label">root folder</span>
            <code class="path-value">{props.settings?.root}</code>
          </div>

          <Show when={error()}>
            <p class="modal-error" role="alert">
              {error()}
            </p>
          </Show>

          <div class="modal-actions">
            <button
              class="btn btn-ghost open-folder"
              type="button"
              onClick={reveal}
            >
              <Icon path={arrowTopRightOnSquare} class="icon" />
              open folder
            </button>
            <button class="btn btn-ghost" type="button" onClick={close}>
              Cancel
            </button>
            <button class="btn btn-solid" type="submit" disabled={!valid() || props.busy}>
              {props.busy ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </Show>
  );
}
