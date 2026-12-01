import { createSignal, onCleanup, onMount, Show } from "solid-js";

import { applyEditorHtml, caretOffset, insertText, serialize, setCaret } from "../lib/editor.js";
import { History } from "../lib/history.js";
import { preview } from "../lib/programs.js";
import { runResult } from "../lib/runtime.js";

/**
 * @typedef {Object} NoteEditorProps
 * @property {string} content
 * @property {boolean} busy
 * @property {(content: string) => void} onSave
 * @property {() => void} onCancel
 */

/**
 * @param {NoteEditorProps} props
 */
export function NoteEditor(props) {
  let area;
  let history;
  let idle = 0;
  let highlight = 0;
  let generation = 0;
  let composing = false;
  const [previewFailed, setPreviewFailed] = createSignal(false);

  async function applyPreview(run, text, caret) {
    const result = await runResult(preview(text));
    if (run !== generation || !area) return;
    if (!result.ok) {
      setPreviewFailed(true);
      return;
    }
    setPreviewFailed(false);
    applyEditorHtml(area, result.value, text, caret);
  }

  function schedulePreview(text, caret) {
    window.clearTimeout(highlight);
    const run = ++generation;
    highlight = window.setTimeout(() => applyPreview(run, text, caret), 24);
  }

  function recordHistory(text) {
    window.clearTimeout(idle);
    idle = window.setTimeout(() => history.push(text), 700);
  }

  function sync() {
    if (!area) return;
    const text = serialize(area);
    recordHistory(text);
    schedulePreview(text, caretOffset(area));
  }

  function applyRaw(text) {
    if (!area) return;
    area.textContent = text;
    if (text.endsWith("\n")) area.append("\u200b");
    area.focus();
    setCaret(area, text.length);
    schedulePreview(text, text.length);
  }

  function undo() {
    window.clearTimeout(idle);
    history.push(serialize(area));
    applyRaw(history.undo());
  }

  function redo() {
    applyRaw(history.redo());
  }

  function flush() {
    window.clearTimeout(idle);
    const text = serialize(area);
    history.push(text);
    return text.trim();
  }

  function save() {
    if (props.busy) return;
    const text = flush();
    if (text) props.onSave(text);
  }

  function onInput() {
    if (composing) return;
    sync();
  }

  function onKeyDown(event) {
    const mod = event.ctrlKey || event.metaKey;
    if (mod && (event.key === "z" || event.key === "Z")) {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      save();
      return;
    }
    if (event.key === "Enter" && event.shiftKey) {
      event.preventDefault();
      insertText(area, "\n");
      sync();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      props.onCancel();
    }
  }

  function onPaste(event) {
    event.preventDefault();
    const text = event.clipboardData?.getData("text/plain") ?? "";
    if (!text) return;
    insertText(area, text);
    sync();
  }

  function onCompositionStart() {
    composing = true;
  }

  function onCompositionEnd() {
    composing = false;
    sync();
  }

  onMount(() => {
    history = new History(props.content);
    if (!area) return;
    area.textContent = props.content;
    if (props.content.endsWith("\n")) area.append("\u200b");
    area.focus();
    setCaret(area, props.content.length);
    schedulePreview(props.content, props.content.length);
  });

  onCleanup(() => {
    window.clearTimeout(idle);
    window.clearTimeout(highlight);
    generation += 1;
  });

  return (
    <div class="editor">
      <div
        class="edit-shell"
        ref={area}
        contentEditable="true"
        role="textbox"
        aria-multiline="true"
        spellcheck={false}
        onInput={onInput}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onCompositionStart={onCompositionStart}
        onCompositionEnd={onCompositionEnd}
      />

      <div class="editor-actions">
        <Show when={previewFailed()}>
          <span class="editor-hint">preview paused</span>
        </Show>
        <button class="btn btn-ghost" type="button" onClick={props.onCancel}>
          Cancel
        </button>
        <button class="btn btn-solid" type="button" onClick={save} disabled={props.busy}>
          {props.busy ? "Saving..." : "Save"}
        </button>
      </div>
    </div>
  );
}
