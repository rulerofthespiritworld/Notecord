const TEXT_NODE = 3;
const ELEMENT_NODE = 1;
const ZERO_WIDTH = "\u200b";

/**
 * @param {HTMLElement} root
 * @param {Node | null} [stopAt]
 * @returns {string}
 */
export function serialize(root, stopAt = null) {
  let out = "";
  const walk = (node) => {
    for (const child of node.childNodes) {
      if (child === stopAt) return true;
      if (child.nodeType === TEXT_NODE) {
        out += child.nodeValue ?? "";
        continue;
      }
      if (child.nodeType !== ELEMENT_NODE) continue;
      if (child.tagName === "BR") {
        out += "\n";
        continue;
      }
      if (walk(child)) return true;
    }
    return false;
  };
  walk(root);
  return out.replace(/\u200b/g, "");
}

/**
 * @param {HTMLElement} root
 * @returns {number | null}
 */
export function caretOffset(root) {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer)) return null;
  const marker = document.createElement("span");
  const at = range.cloneRange();
  at.collapse(true);
  at.insertNode(marker);
  const offset = serialize(root, marker).length;
  marker.remove();
  return offset;
}

/**
 * @param {HTMLElement} root
 * @param {number} offset
 * @returns {void}
 */
export function setCaret(root, offset) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let position = 0;
  let node = walker.nextNode();
  while (node) {
    if (position + node.length >= offset) {
      const range = document.createRange();
      range.setStart(node, Math.min(node.length, Math.max(0, offset - position)));
      range.collapse(true);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      return;
    }
    position += node.length;
    node = walker.nextNode();
  }
  const range = document.createRange();
  range.selectNodeContents(root);
  range.collapse(false);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/**
 * @param {HTMLElement} root
 * @param {string} text
 * @returns {void}
 */
export function insertText(root, text) {
  root.focus();
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return;
  const range = selection.getRangeAt(0);
  range.deleteContents();
  const node = document.createTextNode(text);
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

/**
 * @param {string} html
 * @param {string} raw
 * @returns {string}
 */
export function editorHtml(html, raw) {
  return raw.endsWith("\n") ? `${html}${ZERO_WIDTH}` : html;
}

/**
 * @param {HTMLElement} root
 * @param {string} html
 * @param {string} raw
 * @param {number | null} caret
 * @returns {void}
 */
export function applyEditorHtml(root, html, raw, caret) {
  root.innerHTML = editorHtml(html, raw);
  if (caret != null) setCaret(root, caret);
}
