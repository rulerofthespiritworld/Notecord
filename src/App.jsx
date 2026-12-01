import { createEffect, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import MarkdownIt from "markdown-it";
import taskLists from "markdown-it-task-lists";
import { Icon } from "solid-heroicons";
import { paperAirplane, pencilSquare } from "solid-heroicons/solid-mini";
import { mountAsync as mountDiagram } from "pele/lazy";
import "./App.css";

/* ------------------------------------------------------------------ */
/* Markdown renderer (saved messages)                                 */
/* ------------------------------------------------------------------ */

const md = new MarkdownIt({
  html: false, // raw HTML is escaped — no injection from note content
  linkify: true,
  breaks: true,
  typographer: true,
});

md.use(taskLists, { enabled: false, label: false });

// ```mermaid fences are rendered as Pele diagrams on mount.
const defaultFence = md.renderer.rules.fence;
md.renderer.rules.fence = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  const lang = token.info ? token.info.trim().split(/\s+/)[0].toLowerCase() : "";

  if (lang === "mermaid" || lang === "pele") {
    return (
      '<figure class="diagram" data-diagram>' +
      `<pre class="diagram-source" hidden>${esc(token.content)}</pre>` +
      "</figure>\n"
    );
  }

  return defaultFence(tokens, idx, options, env, self);
};

// External links open in a new tab.
const linkOpen =
  md.renderer.rules.link_open ||
  ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));
md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  tokens[idx].attrSet("target", "_blank");
  tokens[idx].attrSet("rel", "noreferrer noopener");
  return linkOpen(tokens, idx, options, env, self);
};

/* ------------------------------------------------------------------ */
/* Live markdown preview (inside the editor)                          */
/*                                                                    */
/* Every highlight only wraps text — it never adds, removes or        */
/* reorders characters — so the raw markdown stays visible and        */
/* caret offsets stay meaningful.                                     */
/* ------------------------------------------------------------------ */

const ENT = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ENT[c]);

const dim = (s) => `<span class="mk">${esc(s)}</span>`;

function inlineLive(src) {
  let out = "";
  let i = 0;

  while (i < src.length) {
    const rest = src.slice(i);

    // `code span`
    if (rest[0] === "`") {
      const run = (rest.match(/^`+/) || ["`"])[0];
      const close = rest.indexOf(run, run.length);
      if (close > -1) {
        out +=
          dim(run) +
          `<span class="mk-code">${esc(rest.slice(run.length, close))}</span>` +
          dim(run);
        i += close + run.length;
        continue;
      }
    }

    // **bold** / __bold__
    if (rest.startsWith("**") || rest.startsWith("__")) {
      const mark = rest.slice(0, 2);
      const close = rest.indexOf(mark, 2);
      if (close > 2) {
        out +=
          dim(mark) +
          `<strong>${inlineLive(rest.slice(2, close))}</strong>` +
          dim(mark);
        i += close + 2;
        continue;
      }
    }

    // ~~strike~~
    if (rest.startsWith("~~")) {
      const close = rest.indexOf("~~", 2);
      if (close > 2) {
        out += dim("~~") + `<del>${inlineLive(rest.slice(2, close))}</del>` + dim("~~");
        i += close + 2;
        continue;
      }
    }

    // *italic* / _italic_
    if (rest[0] === "*" || rest[0] === "_") {
      const ch = rest[0];
      let close = rest.indexOf(ch, 1);
      if (close > 1 && rest[close + 1] === ch) close = rest.indexOf(ch, close + 2);
      if (close > 1) {
        out += dim(ch) + `<em>${inlineLive(rest.slice(1, close))}</em>` + dim(ch);
        i += close + 1;
        continue;
      }
    }

    // ==highlight==
    if (rest.startsWith("==")) {
      const close = rest.indexOf("==", 2);
      if (close > 2) {
        out += dim("==") + `<mark>${inlineLive(rest.slice(2, close))}</mark>` + dim("==");
        i += close + 2;
        continue;
      }
    }

    // [text](url)
    if (rest[0] === "[") {
      const m = rest.match(/^\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/);
      if (m) {
        out +=
          dim("[") +
          `<span class="mk-link">${inlineLive(m[1])}</span>` +
          dim("](") +
          `<span class="mk-url">${esc(m[2])}</span>` +
          dim(")");
        i += m[0].length;
        continue;
      }
    }

    out += esc(src[i]);
    i += 1;
  }

  return out;
}

function highlightLine(line, state) {
  // fenced code
  if (/^\s*(```+|~~~+)/.test(line)) {
    state.fence = !state.fence;
    return `<span class="mk">${esc(line)}</span>`;
  }
  if (state.fence) {
    return `<span class="mk-code">${esc(line)}</span>`;
  }

  let m;

  // headings
  if ((m = line.match(/^(\s*)(#{1,6})(\s+)(.*)$/))) {
    return (
      esc(m[1]) +
      dim(m[2]) +
      esc(m[3]) +
      `<span class="lv lv-h${m[2].length}">${inlineLive(m[4])}</span>`
    );
  }

  // blockquote
  if ((m = line.match(/^(\s*)(>)(\s?)(.*)$/))) {
    return (
      esc(m[1]) +
      dim(">") +
      esc(m[3]) +
      `<span class="mk-quote">${inlineLive(m[4])}</span>`
    );
  }

  // horizontal rule
  if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
    return `<span class="mk">${esc(line)}</span>`;
  }

  // task list
  if ((m = line.match(/^(\s*)([-*+])(\s+)(\[[ xX]\])(\s+)(.*)$/))) {
    return (
      esc(m[1]) +
      dim(m[2]) +
      esc(m[3]) +
      `<span class="mk-task">${esc(m[4])}</span>` +
      esc(m[5]) +
      inlineLive(m[6])
    );
  }

  // bullet / ordered list
  if ((m = line.match(/^(\s*)([-*+]|\d{1,9}[.)])(\s+)(.*)$/))) {
    return esc(m[1]) + dim(m[2]) + esc(m[3]) + inlineLive(m[4]);
  }

  return inlineLive(line);
}

function renderLive(text) {
  const state = { fence: false };
  return String(text)
    .split("\n")
    .map((line) => highlightLine(line, state))
    .join("\n");
}

/* ------------------------------------------------------------------ */
/* Editor ↔ text helpers                                              */
/* ------------------------------------------------------------------ */

function serialize(root, stopAt) {
  let out = "";
  let done = false;

  const walk = (node) => {
    for (const child of node.childNodes) {
      if (done) return;
      if (child === stopAt) {
        done = true;
        return;
      }
      if (child.nodeType === Node.TEXT_NODE) {
        out += child.nodeValue;
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        if (child.tagName === "BR") out += "\n";
        else walk(child);
      }
    }
  };

  walk(root);
  return out.replace(/\u200b/g, "");
}

/** Caret position as an offset into the serialized markdown text. */
function caretOffset(root) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;

  const range = sel.getRangeAt(0);
  if (!root.contains(range.startContainer)) return null;

  const marker = document.createElement("span");
  const at = range.cloneRange();
  at.collapse(true);
  at.insertNode(marker);

  const offset = serialize(root, marker).length;
  marker.remove();
  return offset;
}

function setCaret(root, offset) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let pos = 0;
  let node;

  while ((node = walker.nextNode())) {
    if (pos + node.length >= offset) {
      const range = document.createRange();
      range.setStart(node, Math.min(node.length, Math.max(0, offset - pos)));
      range.collapse(true);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      return;
    }
    pos += node.length;
  }

  const range = document.createRange();
  range.selectNodeContents(root);
  range.collapse(false);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

/* ------------------------------------------------------------------ */
/* Message body — markdown + mounted Pele diagrams                    */
/* ------------------------------------------------------------------ */

function MessageText(props) {
  let root;
  let mounted = [];
  let generation = 0;

  const teardown = () => {
    generation += 1;
    for (const diagram of mounted) diagram.destroy();
    mounted = [];
  };

  const attach = () => {
    teardown();
    const gen = generation;
    if (!root) return;

    const figures = [...root.querySelectorAll("figure[data-diagram]")];

    for (const figure of figures) {
      const sourceEl = figure.querySelector(".diagram-source");
      if (!sourceEl) continue;

      const source = sourceEl.textContent;
      sourceEl.remove();
      figure.classList.add("diagram-loading");

      mountDiagram(figure, source, { zoom: false })
        .then((diagram) => {
          // The message was re-rendered while the diagram type loaded.
          if (gen !== generation || !figure.isConnected) {
            diagram.destroy();
            return;
          }
          figure.classList.remove("diagram-loading");
          figure.classList.add("diagram-ready");
          mounted.push(diagram);
        })
        .catch((error) => {
          if (gen !== generation) return;
          figure.classList.remove("diagram-loading");
          figure.classList.add("diagram-error");
          figure.textContent = error instanceof Error ? error.message : String(error);
        });
    }

    // Upgrade fenced code blocks to highlighted markup once the
    // language grammar has loaded. Unknown languages stay as plain code.
    // The highlighter (and each grammar) is loaded on demand.
    const blocks = [...root.querySelectorAll("pre > code")].filter((codeEl) =>
      [...codeEl.classList].some((c) => c.startsWith("language-"))
    );
    if (!blocks.length) return;

    import("./highlight.js")
      .then(({ highlightCode }) => {
        if (gen !== generation) return;

        for (const codeEl of blocks) {
          if (!codeEl.isConnected) continue;

          const langClass = [...codeEl.classList].find((c) => c.startsWith("language-"));
          const pre = codeEl.parentElement;
          const source = codeEl.textContent;
          const language = langClass.slice("language-".length);

          highlightCode(source, language)
            .then((html) => {
              if (!html || gen !== generation || !pre.isConnected) return;
              const template = document.createElement("template");
              template.innerHTML = html;
              const next = template.content.firstElementChild;
              if (next) pre.replaceWith(next);
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  };

  // The innerHTML prop is applied in the same render batch; mounting after
  // a microtask means the placeholder figures are already in the document.
  createEffect(() => {
    props.content;
    queueMicrotask(attach);
  });

  onCleanup(teardown);

  return (
    <div
      class="message-text md"
      ref={root}
      innerHTML={md.render(String(props.content))}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Mock data — every message belongs to the one local user.           */
/* ------------------------------------------------------------------ */

const SELF = {
  name: "Notecord",
  gradient: "linear-gradient(135deg, #3a3a3a 0%, #141414 100%)",
};

const MINUTE = 60 * 1000;

function timeAgo(minutes) {
  return new Date(Date.now() - minutes * MINUTE);
}

const MOCK_MESSAGES = [
  {
    id: 1,
    content: "hey — this is the new notepad channel.",
    at: timeAgo(184),
  },
  {
    id: 2,
    content:
      "everything I write here stays local. no servers, no other members, just me and my notes.",
    at: timeAgo(183),
  },
  {
    id: 3,
    content:
      "### things to remember\n\n- ship the build on friday\n- reply to sam\n- buy coffee ☕\n- ~~cancel the gym~~ reschedule it\n- [ ] water the plants\n- [x] write the changelog #todo",
    at: timeAgo(131),
  },
  {
    id: 4,
    content:
      "quick snippet for tomorrow:\n\n```sh\ncargo tauri build\n```\n\nthen tag `v0.2.0` and push. #snippet",
    at: timeAgo(129),
  },
  { id: 5, content: "good. pinned it.", at: timeAgo(48) },
  {
    id: 6,
    content:
      "design notes look great btw — *the dark theme feels right.*\n\n> keep the palette monochrome, let the text do the talking.\n\n| where | status |\n| --- | --- |\n| chat | done |\n| editor | soon |",
    at: timeAgo(12),
  },
  {
    id: 7,
    content:
      "how a note becomes a diagram:\n\n```mermaid\nflowchart LR\n  A[note] --> B[markdown]\n  B --> C[pele]\n  C --> D[svg]\n```\n\n#diagram #docs",
    at: timeAgo(4),
  },
];

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

const pad = (n) => String(n).padStart(2, "0");

const clock = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

const fullStamp = (d) =>
  `${d.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  })} at ${clock(d)}`;

function autosize(el, max = 200) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, max)}px`;
}

/* ------------------------------------------------------------------ */
/* Tags — trailing #words in a note become chips in the message meta  */
/* ------------------------------------------------------------------ */

const TAG_RE = /(^|[\s(])#([A-Za-z0-9][\w-]*)/g;

const collapseSpaces = (text) =>
  text.replace(/^([ \t]*)([\s\S]*)$/, (m, lead, rest) =>
    lead + rest.replace(/[ \t]{2,}/g, " ")
  );

/**
 * Pulls `#tag` tokens out of the note body (outside code fences and
 * inline code) and returns them with a body that no longer contains them.
 */
function splitTags(markdown) {
  const tags = [];
  let fence = false;

  const body = String(markdown)
    .split("\n")
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) {
        fence = !fence;
        return line;
      }
      if (fence) return line;

      return line
        .split(/(`+[^`\n]*`+)/g)
        .map((part, index) => {
          if (index % 2 === 1) return part; // inline code

          let changed = false;
          const next = part.replace(TAG_RE, (match, prefix, raw) => {
            tags.push(raw);
            changed = true;
            return prefix;
          });

          return changed ? collapseSpaces(next) : next;
        })
        .join("");
    })
    .join("\n")
    .replace(/[ \t]+\n/g, "\n");

  const seen = new Set();
  const unique = [];
  for (const tag of tags) {
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(tag);
  }

  return { tags: unique, body };
}

function withTags(message) {
  return { ...message, ...splitTags(message.content) };
}

/* ------------------------------------------------------------------ */
/* App                                                                */
/* ------------------------------------------------------------------ */

let nextId = 1000;

export default function App() {
  const [messages, setMessages] = createSignal(
    MOCK_MESSAGES.map((m) => withTags({ ...m, author: SELF }))
  );
  const [draft, setDraft] = createSignal("");
  const [editingId, setEditingId] = createSignal(null);
  const [editDraft, setEditDraft] = createSignal("");

  let scroller;
  let textarea;
  let editArea;

  // Undo history for the markdown editor (the DOM is rewritten while
  // typing, so the native undo stack can't be relied on).
  let history = [];
  let histIndex = -1;
  let idleTimer = 0;
  let composing = false;

  const scrollToBottom = () => {
    if (!scroller) return;
    scroller.scrollTop = scroller.scrollHeight;
  };

  /* ---- composer --------------------------------------------------- */

  const send = () => {
    const content = draft().trim();
    if (!content) return;

    setMessages((prev) => [
      ...prev,
      withTags({ id: nextId++, author: SELF, content, at: new Date() }),
    ]);
    setDraft("");
    queueMicrotask(() => {
      autosize(textarea, 200);
      scrollToBottom();
      textarea?.focus();
    });
  };

  const onComposerKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  /* ---- live editor ------------------------------------------------ */

  // Snapshot the text after a short idle: one undo step per typing burst.
  const pushHistory = (text) => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (history[histIndex] === text) return;
      history = history.slice(0, histIndex + 1);
      history.push(text);
      histIndex = history.length - 1;
    }, 700);
  };

  const editorHTML = (text) =>
    renderLive(text) + (String(text).endsWith("\n") ? "\u200b" : "");

  const renderEditor = (text, caret) => {
    if (!editArea) return;
    editArea.innerHTML = editorHTML(text);
    if (caret != null) setCaret(editArea, caret);
  };

  const applyHistory = (text) => {
    clearTimeout(idleTimer);
    setEditDraft(text);
    renderEditor(text, text.length);
    editArea?.focus();
  };

  const undo = () => {
    clearTimeout(idleTimer);

    const current = editArea ? serialize(editArea) : editDraft();
    if (history[histIndex] !== current) {
      history = history.slice(0, histIndex + 1);
      history.push(current);
      histIndex = history.length - 1;
    }

    if (histIndex <= 0) return;
    histIndex -= 1;
    applyHistory(history[histIndex]);
  };

  const redo = () => {
    if (histIndex >= history.length - 1) return;
    histIndex += 1;
    applyHistory(history[histIndex]);
  };

  const syncEditor = () => {
    const el = editArea;
    if (!el) return;
    const caret = caretOffset(el);
    const raw = serialize(el);
    renderEditor(raw, caret);
    pushHistory(raw);
    setEditDraft(raw);
  };

  // Insert plain text at the caret. Done by hand (instead of
  // execCommand) so the re-render never races the browser's caret.
  const insertText = (text) => {
    const el = editArea;
    if (!el) return;
    el.focus();

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;

    const range = sel.getRangeAt(0);
    range.deleteContents();
    const node = document.createTextNode(text);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);

    syncEditor();
  };

  const onEditInput = (e) => {
    if (composing) return;
    editArea = e.currentTarget;
    syncEditor();
  };

  const onEditPaste = (e) => {
    e.preventDefault();
    const text = e.clipboardData?.getData("text/plain") ?? "";
    if (text) insertText(text);
  };

  const mountEditor = (el, content) => {
    editArea = el;
    clearTimeout(idleTimer);
    history = [content];
    histIndex = 0;
    el.innerHTML = editorHTML(content);
    queueMicrotask(() => {
      el.focus();
      setCaret(el, content.length);
    });
  };

  const onEditKeyDown = (e) => {
    const mod = e.ctrlKey || e.metaKey;

    if (mod && (e.key === "z" || e.key === "Z")) {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      saveEdit();
      return;
    }

    if (e.key === "Enter" && e.shiftKey) {
      e.preventDefault();
      insertText("\n");
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      cancelEdit();
    }
  };

  /* ---- editing lifecycle ------------------------------------------ */

  const startEdit = (msg) => {
    setEditDraft(msg.content);
    setEditingId(msg.id);
  };

  const cancelEdit = () => {
    clearTimeout(idleTimer);
    setEditingId(null);
    setEditDraft("");
  };

  const saveEdit = () => {
    const id = editingId();
    if (id == null) return;

    const content = (editArea ? serialize(editArea) : editDraft()).trim();
    cancelEdit();
    if (!content) return;

    setMessages((prev) =>
      prev.map((m) => (m.id === id ? withTags({ ...m, content }) : m))
    );
  };

  onMount(() => {
    autosize(textarea, 200);
    scrollToBottom();
  });

  // Keep the view pinned to the newest message.
  createEffect(() => {
    messages();
    queueMicrotask(scrollToBottom);
  });

  return (
    <div class="app">
      <div class="messages" ref={scroller}>
        <For each={messages()}>
          {(msg) => (
            <div class="message" classList={{ editing: editingId() === msg.id }}>
              <div class="message-head">
                <div class="avatar" style={{ background: msg.author.gradient }}>
                  {msg.author.name[0]}
                </div>
                <time class="time" datetime={msg.at.toISOString()} title={fullStamp(msg.at)}>
                  {clock(msg.at)}
                </time>

                <Show when={msg.tags.length > 0}>
                  <div class="tags">
                    <For each={msg.tags}>{(tag) => <span class="tag">#{tag}</span>}</For>
                  </div>
                </Show>

                <Show when={editingId() !== msg.id}>
                  <button
                    class="edit-btn"
                    type="button"
                    title="Edit message"
                    aria-label="Edit message"
                    onClick={() => startEdit(msg)}
                  >
                    <Icon path={pencilSquare} class="icon" />
                  </button>
                </Show>
              </div>

              <Show
                when={editingId() === msg.id}
                fallback={<MessageText content={msg.body} />}
              >
                <div class="editor">
                  <div
                    class="edit-shell"
                    ref={(el) => mountEditor(el, msg.content)}
                    contenteditable="true"
                    role="textbox"
                    aria-multiline="true"
                    spellcheck={false}
                    onInput={onEditInput}
                    onKeyDown={onEditKeyDown}
                    onPaste={onEditPaste}
                    onCompositionStart={() => (composing = true)}
                    onCompositionEnd={(e) => {
                      composing = false;
                      onEditInput(e);
                    }}
                  />

                  <div class="editor-actions">
                    <button class="btn btn-ghost" type="button" onClick={cancelEdit}>
                      Cancel
                    </button>
                    <button class="btn btn-solid" type="button" onClick={saveEdit}>
                      Save
                    </button>
                  </div>
                </div>
              </Show>
            </div>
          )}
        </For>

      </div>

      <div class="composer-wrap">
        <form
          class="composer"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <div class="input-shell">
            <textarea
              ref={textarea}
              class="input"
              rows="1"
              placeholder="whats on your mind..."
              value={draft()}
              spellcheck={false}
              onInput={(e) => {
                setDraft(e.currentTarget.value);
                autosize(e.currentTarget, 200);
              }}
              onKeyDown={onComposerKeyDown}
            />

            <button
              class="send"
              classList={{ active: draft().trim().length > 0 }}
              type="submit"
              title="Send"
              aria-label="Send message"
              disabled={draft().trim().length === 0}
            >
              <Icon path={paperAirplane} class="icon send-icon" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
