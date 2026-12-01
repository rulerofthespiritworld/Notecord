import { describe, expect, it } from "vitest";

import {
  applyEditorHtml,
  caretOffset,
  editorHtml,
  insertText,
  serialize,
  setCaret,
} from "./editor.js";

function editor(html) {
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.append(root);
  return root;
}

describe("serialize", () => {
  it("reads text nodes", () => {
    expect(serialize(editor("hello"))).toBe("hello");
  });

  it("converts line breaks", () => {
    expect(serialize(editor("one<br>two"))).toBe("one\ntwo");
  });

  it("walks nested markup", () => {
    expect(serialize(editor("hello <strong>bold</strong> world"))).toBe("hello bold world");
  });

  it("removes zero width placeholders", () => {
    expect(serialize(editor("line\u200b"))).toBe("line");
  });

  it("stops before a marker", () => {
    const root = editor("before <span id='mark'>after</span>");
    expect(serialize(root, root.querySelector("#mark"))).toBe("before ");
  });
});

describe("caret", () => {
  it("round trips a caret offset", () => {
    const root = editor("hello <strong>bold</strong> world");
    setCaret(root, 8);
    expect(caretOffset(root)).toBe(8);
  });

  it("clamps past the end", () => {
    const root = editor("short");
    setCaret(root, 100);
    expect(caretOffset(root)).toBe(5);
  });

  it("returns null without a selection", () => {
    const root = editor("hello");
    window.getSelection()?.removeAllRanges();
    expect(caretOffset(root)).toBeNull();
  });

  it("returns null when the selection is outside", () => {
    const root = editor("hello");
    const other = editor("other");
    setCaret(other, 1);
    expect(caretOffset(root)).toBeNull();
  });
});

describe("insertText", () => {
  it("inserts at the caret", () => {
    const root = editor("hello world");
    setCaret(root, 5);
    insertText(root, "!");
    expect(serialize(root)).toBe("hello! world");
  });

  it("inserts new lines", () => {
    const root = editor("ab");
    setCaret(root, 1);
    insertText(root, "\n");
    expect(serialize(root)).toBe("a\nb");
  });
});

describe("editorHtml", () => {
  it("keeps trailing new lines visible", () => {
    expect(editorHtml("<p>a</p>", "a\n")).toBe("<p>a</p>\u200b");
  });

  it("leaves other content alone", () => {
    expect(editorHtml("<p>a</p>", "a")).toBe("<p>a</p>");
  });
});

describe("applyEditorHtml", () => {
  it("replaces content and restores the caret", () => {
    const root = editor("old");
    applyEditorHtml(root, "<p>new</p>", "new", 2);
    expect(serialize(root)).toBe("new");
    expect(caretOffset(root)).toBe(2);
  });

  it("adds a placeholder for a trailing new line", () => {
    const root = editor("");
    applyEditorHtml(root, "line\n", "line\n", 4);
    expect(root.textContent).toContain("\u200b");
    expect(serialize(root)).toBe("line\n");
  });
});
