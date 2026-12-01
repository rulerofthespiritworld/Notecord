import { createEffect, createSignal, For, onMount, Show } from "solid-js";

import { Composer } from "./components/Composer.jsx";
import { ErrorBanner } from "./components/ErrorBanner.jsx";
import { Note } from "./components/Note.jsx";
import { failureMessage } from "./lib/errors.js";
import { createNote, loadNotebook, updateNote } from "./lib/programs.js";
import { runResult } from "./lib/runtime.js";

/**
 * @typedef {Object} UiFailure
 * @property {string} message
 * @property {(() => void) | null} retry
 */

export default function App() {
  const [notes, setNotes] = createSignal([]);
  const [draft, setDraft] = createSignal("");
  const [editingId, setEditingId] = createSignal(null);
  const [booting, setBooting] = createSignal(true);
  const [pending, setPending] = createSignal(false);
  const [failure, setFailure] = createSignal(null);
  let scroller;

  function scrollToBottom() {
    if (!scroller) return;
    scroller.scrollTop = scroller.scrollHeight;
  }

  function report(error, retry = null) {
    setFailure({ message: failureMessage(error), retry });
  }

  async function load() {
    setBooting(true);
    const result = await runResult(loadNotebook);
    setBooting(false);
    if (!result.ok) {
      report(result.error, load);
      return;
    }
    setNotes(result.value.notes);
  }

  async function send(content) {
    setPending(true);
    const result = await runResult(createNote(content));
    setPending(false);
    if (!result.ok) {
      report(result.error);
      return;
    }
    setNotes((previous) => [...previous, result.value]);
    setDraft("");
  }

  async function save(id, content) {
    setPending(true);
    const result = await runResult(updateNote(id, content));
    setPending(false);
    if (!result.ok) {
      report(result.error);
      return;
    }
    setNotes((previous) =>
      previous.map((note) => (note.id === result.value.id ? result.value : note))
    );
    setEditingId(null);
  }

  function retry() {
    const current = failure()?.retry;
    setFailure(null);
    current?.();
  }

  onMount(load);

  createEffect(() => {
    notes();
    queueMicrotask(scrollToBottom);
  });

  return (
    <div class="app">
      <div class="messages" ref={scroller}>
        <Show when={booting()}>
          <div class="app-loading" role="status">
            <span class="loading-mark" />
            opening notebook
          </div>
        </Show>

        <For each={notes()}>
          {(note) => (
            <Note
              note={note}
              editing={editingId() === note.id}
              busy={pending()}
              onEdit={() => setEditingId(note.id)}
              onCancel={() => setEditingId(null)}
              onSave={(content) => save(note.id, content)}
            />
          )}
        </For>
      </div>

      <div class="composer-wrap">
        <ErrorBanner
          failure={failure()}
          onRetry={failure()?.retry ? retry : null}
          onDismiss={() => setFailure(null)}
        />
        <Composer
          value={draft()}
          busy={pending()}
          onInput={setDraft}
          onSubmit={send}
        />
      </div>
    </div>
  );
}
