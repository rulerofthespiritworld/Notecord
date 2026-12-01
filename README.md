# Notecord

A local-first markdown notebook. Every note lives on this machine, in one JSON file managed by Rust.

## Stack

- Tauri 2 with a Rust backend for storage, markdown rendering, tagging, live editor highlighting, and syntax highlighting.
- SolidJS for the interface, typed with JSDoc.
- Effect for backend calls, schema decoding, retries, timeouts, and error handling.
- Vitest and `@effect/vitest` for the frontend suite, plus Rust's built-in test runner for the backend.

## Architecture

`src-tauri/src` owns the notebook:

- `store.rs` persists notes and seeds a new notebook.
- `markdown.rs` renders notes, code blocks, tables, task lists, autolinks, and diagram placeholders.
- `live.rs` renders the lightweight markup preview used inside the editor.
- `tags.rs` extracts trailing `#tags` outside code.
- `model.rs` shapes the data sent to the interface.
- `error.rs` exposes stable error codes to the frontend.

The SolidJS side only owns presentation and DOM behavior:

- `src/lib/backend.js` is the Effect service layer over Tauri commands.
- `src/lib/programs.js` contains the typed application workflows.
- `src/lib/editor.js` handles contenteditable serialization and caret placement.
- `src/components` contains the note list, editor, composer, and error banner.

## Scripts

```sh
bun run dev
bun run tauri dev
bun run build
bun run test
bun run test:rust
bun run check
```
