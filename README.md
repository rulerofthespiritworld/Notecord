# Notecord

A local-first notes app with a Discord-style message stream. There are no servers, accounts, frontmatter blocks, or database files.

## Files and folders

Notecord stores markdown in `~/Documents/Notecord` by default:

```text
Notecord/
  01_12_2026_16_10_41.md
  02_12_2026_09_05_00.md
  Notes_01_12_2026_16_10_41/
    01_12_2026_16_12_08.md
    02_12_2026_09_06_00.md
```

Every message is one plain `.md` file. Filenames and deeplink folder timestamps always use `dd_mm_yyyy_hh_mm_ss`. Topic bars use a readable timestamp such as `01/12/2026 16:10:41`; the display pattern is configurable in settings.

`[[Notes]]` is a deeplink, not a filename. It renders as a link inside a normal message and creates a timestamped `Notes_<stamp>` folder if needed. **The message stays in the current stream.** Click the link to open its folder; messages written inside that stream go into that folder.

## Interface

- The root page is a single message feed and composer.
- The root page has a **notecord** topbar; deeplink pages keep their name and formatted creation timestamp.
- Pin or unpin any message from its hover controls or right-click menu.
- The topbar and composer pin buttons open the current folder’s pinned messages, like Discord. Click a pinned entry to jump to its message.
- Pin records live in `.notecord-pins.json`, outside the markdown files.
- Its small bar has a back arrow and `#Name` on the left, and the folder’s formatted creation timestamp and pin button on the right.
- Settings sit in the composer, next to the send button.
- Settings change the root folder name, parent location, and timestamp format. Existing notes are not moved.
- Markdown editing, `#tags`, code highlighting, tables, task lists, and diagrams are supported.

## Architecture

The Tauri/Rust backend:

- `src-tauri/src/store.rs` reads and writes root markdown files and deeplink folders.
- `src-tauri/src/settings.rs` formats timestamps and resolves the notebook root.
- `src-tauri/src/wiki.rs` extracts wikilinks outside code.
- `src-tauri/src/markdown.rs` renders markdown and clickable wikilinks.
- `src-tauri/src/live.rs` highlights markup while editing.
- `src-tauri/src/model.rs` shapes the notebook sent to the frontend.
- `src-tauri/src/lib.rs` exposes the Tauri commands.

The SolidJS frontend owns presentation and DOM editing:

- `src/lib/backend.js` and `src/lib/programs.js` call backend workflows through Effect.
- `src/lib/editor.js` handles contenteditable text and caret placement.
- `src/components/Composer.jsx` contains the composer and settings button.
- `src/components/TopicBar.jsx` displays a deeplink page header.
- `src/components/NoteEditor.jsx` and `src/components/NoteText.jsx` handle editing and rendering.

JSDoc types frontend APIs. Rust tests cover filesystem behavior, scraping, rendering, and settings; Vitest covers UI and backend integration.

## Scripts

```sh
bun run tauri dev
bun run dev
bun run build
bun run test
bun run test:rust
bun run check
```
