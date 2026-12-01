import { createEffect, createSignal, For, onMount, Show } from "solid-js";

import { Composer } from "./components/Composer.jsx";
import { ContextMenu } from "./components/ContextMenu.jsx";
import { DeleteDialog } from "./components/DeleteDialog.jsx";
import { ErrorBanner } from "./components/ErrorBanner.jsx";
import { Note } from "./components/Note.jsx";
import { PinnedPanel } from "./components/PinnedPanel.jsx";
import { SettingsDialog } from "./components/SettingsDialog.jsx";
import { TopicBar } from "./components/TopicBar.jsx";
import { failureMessage } from "./lib/errors.js";
import {
  createNote,
  deleteNote,
  deleteTopic,
  loadNotebook,
  openFolder,
  openTopic as followTopic,
  saveSettings as persistSettings,
  togglePin,
  updateNote,
} from "./lib/programs.js";
import { runResult } from "./lib/runtime.js";

export default function App() {
  const [notebook, setNotebook] = createSignal(null);
  const [draft, setDraft] = createSignal("");
  const [view, setView] = createSignal({ kind: "root" });
  const [editingId, setEditingId] = createSignal(null);
  const [booting, setBooting] = createSignal(true);
  const [pending, setPending] = createSignal(false);
  const [failure, setFailure] = createSignal(null);
  const [settingsOpen, setSettingsOpen] = createSignal(false);
  const [menu, setMenu] = createSignal(null);
  const [deleting, setDeleting] = createSignal(null);
  const [pinsOpen, setPinsOpen] = createSignal(false);
  let scroller;

  const topic = () => {
    const current = view();
    return notebook()?.topics.find((item) => item.id === current.id) ?? null;
  };

  const feed = () => {
    const current = view();
    return notebook()?.notes.filter((note) => note.topic === (current.id ?? "")) ?? [];
  };

  const placeholder = () => {
    const current = topic();
    return current ? `write in #${current.name}...` : "whats on your mind...";
  };

  const pinned = () => feed().filter((note) => note.pinned);

  function scrollToBottom() {
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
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
    setNotebook(result.value);
    setView({ kind: "root" });
    queueMicrotask(scrollToBottom);
  }

  function back() {
    setView({ kind: "root" });
    setEditingId(null);
    setPinsOpen(false);
  }

  async function openTopic(raw) {
    const name = (raw ?? "").trim();
    if (!name) return;
    const result = await runResult(followTopic(name));
    if (!result.ok) return report(result.error);
    setNotebook(result.value);
    const match = result.value.topics.find(
      (item) => item.name.toLowerCase() === name.toLowerCase()
    );
    setEditingId(null);
    if (match) setView({ kind: "topic", ...match });
    setPinsOpen(false);
  }

  async function send(content) {
    setPending(true);
    const result = await runResult(createNote(content, view().id ?? "", null));
    setPending(false);
    if (!result.ok) return report(result.error);
    setNotebook((book) => ({
      ...book,
      notes: [...book.notes, result.value],
    }));
    setDraft("");
    queueMicrotask(scrollToBottom);
  }

  async function save(id, content) {
    setPending(true);
    const result = await runResult(updateNote(view().id ?? "", id, content));
    setPending(false);
    if (!result.ok) return report(result.error);
    setNotebook((book) => ({
      ...book,
      notes: book.notes.map((note) =>
        note.topic === result.value.topic && note.id === result.value.id ? result.value : note
      ),
    }));
    setEditingId(null);
  }

  function openMenu(event, kind, target) {
    const x = Math.min(event.clientX, window.innerWidth - 164);
    const y = Math.min(event.clientY, window.innerHeight - 116);
    setMenu({ kind, target, x: Math.max(8, x), y: Math.max(8, y) });
  }

  async function openLinkedFolderMenu(name, event) {
    const existing = notebook()?.topics.find(
      (item) => item.name.toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      openMenu(event, "topic", existing);
      return;
    }
    const result = await runResult(followTopic(name));
    if (!result.ok) return report(result.error);
    setNotebook(result.value);
    const match = result.value.topics.find(
      (item) => item.name.toLowerCase() === name.toLowerCase()
    );
    if (match) openMenu(event, "topic", match);
  }

  function requestDelete(kind, target) {
    setMenu(null);
    setDeleting({ kind, target });
  }

  async function toggleMessagePin(note) {
    const result = await runResult(togglePin(note.topic, note.id));
    if (!result.ok) return report(result.error);
    setNotebook(result.value);
  }

  function jumpToNote(note) {
    setPinsOpen(false);
    if (!scroller) return;
    const target = [...scroller.querySelectorAll(".message")].find(
      (element) => element.dataset.noteId === note.id && element.dataset.noteTopic === note.topic
    );
    target?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }

  async function confirmDelete() {
    const current = deleting();
    if (!current || pending()) return;
    setPending(true);
    const result = current.kind === "note"
      ? await runResult(deleteNote(current.target.topic, current.target.id))
      : await runResult(deleteTopic(current.target.id));
    setPending(false);
    if (!result.ok) return report(result.error);
    if (current.kind === "note") {
      setNotebook((book) => ({
        ...book,
        notes: book.notes.filter((note) =>
          note.id !== current.target.id || note.topic !== current.target.topic
        ),
      }));
    } else {
      setNotebook(result.value);
      if (view().id === current.target.id) back();
    }
    setDeleting(null);
  }

  async function revealFolder() {
    const result = await runResult(openFolder());
    if (!result.ok) {
      report(result.error);
      return false;
    }
    return true;
  }

  async function saveSettings(input) {
    setPending(true);
    const result = await runResult(persistSettings(input));
    setPending(false);
    if (!result.ok) {
      report(result.error);
      return false;
    }
    setNotebook(result.value);
    setView({ kind: "root" });
    setSettingsOpen(false);
    return true;
  }

  onMount(load);

  createEffect(() => {
    if (notebook()) queueMicrotask(scrollToBottom);
  });

  return (
    <Show
      when={notebook()}
      fallback={
        <div class="app splash">
          <Show when={booting()}>
            <div class="app-loading" role="status">
              <span class="loading-mark" />
              opening notebook
            </div>
          </Show>
          <div class="splash-error">
            <ErrorBanner
              failure={failure()}
              onDismiss={() => setFailure(null)}
            />
          </div>
        </div>
      }
    >
      {(book) => (
        <div class="app">
          <main class="main">
            <TopicBar
              open
              root={view().kind === "root"}
              topic={topic()?.name}
              stamp={topic()?.stamp}
              pinCount={pinned().length}
              pinsOpen={pinsOpen()}
              onBack={back}
              onPins={() => setPinsOpen((open) => !open)}
              onContextMenu={(event) => openMenu(event, "topic", topic())}
            />

            <PinnedPanel
              open={pinsOpen()}
              notes={pinned()}
              onClose={() => setPinsOpen(false)}
              onSelect={jumpToNote}
              onUnpin={toggleMessagePin}
            />

            <div class="messages" ref={scroller}>
              <Show when={booting()}>
                <div class="app-loading" role="status">
                  <span class="loading-mark" />
                  opening notebook
                </div>
              </Show>

              <For each={feed()}>
                {(note) => (
                  <Note
                    note={note}
                    editing={editingId() === note.id}
                    busy={pending()}
                    onEdit={() => setEditingId(note.id)}
                    onCancel={() => setEditingId(null)}
                    onSave={(content) => save(note.id, content)}
                    onOpenLink={openTopic}
                    onPin={() => toggleMessagePin(note)}
                    onDelete={() => requestDelete("note", note)}
                    onContextMenu={(event) => openMenu(event, "note", note)}
                    onFolderContextMenu={openLinkedFolderMenu}
                  />
                )}
              </For>
            </div>

            <div class="composer-wrap">
              <ErrorBanner
                failure={failure()}
                onDismiss={() => setFailure(null)}
              />
              <Composer
                value={draft()}
                busy={pending()}
                placeholder={placeholder()}
                onInput={setDraft}
                onSubmit={send}
                onSettings={() => setSettingsOpen(true)}
                onPins={() => setPinsOpen((open) => !open)}
                pinsOpen={pinsOpen()}
              />
            </div>
          </main>

          <Show when={menu()}>
            {(current) => (
              <ContextMenu
                x={current().x}
                y={current().y}
                folder={current().kind === "topic"}
                pinned={current().kind === "note" && current().target.pinned}
                onPin={() => toggleMessagePin(current().target)}
                onDelete={() => requestDelete(current().kind, current().target)}
                onClose={() => setMenu(null)}
              />
            )}
          </Show>

          <DeleteDialog
            open={deleting() !== null}
            folder={deleting()?.kind === "topic"}
            busy={pending()}
            onCancel={() => setDeleting(null)}
            onConfirm={confirmDelete}
          />

          <SettingsDialog
            open={settingsOpen()}
            settings={book().settings}
            busy={pending()}
            onClose={() => setSettingsOpen(false)}
            onSave={saveSettings}
            onReveal={revealFolder}
          />
        </div>
      )}
    </Show>
  );
}
