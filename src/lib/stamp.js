const pad = (value) => String(value).padStart(2, "0");

/**
 * @param {string} value
 * @returns {string}
 */
export function safeStamp(value) {
  let out = "";
  let dashed = false;
  for (const ch of value.trim()) {
    if (/[\p{L}\p{N}._-]/u.test(ch)) {
      out += ch;
      dashed = ch === "-";
      continue;
    }
    if (!dashed && out) {
      out += "-";
      dashed = true;
    }
  }
  return out.replace(/^[-. ]+|[-. ]+$/g, "").slice(0, 80);
}

/**
 * @param {string} pattern
 * @param {Date} date
 * @returns {string}
 */
function replaceTokens(value, tokens) {
  let out = value;
  for (const [token, replacement] of tokens) {
    out = out.split(token).join(replacement);
  }
  return out;
}

export function formatStamp(pattern, date) {
  const hour = pattern.indexOf("HH") >= 0 ? pattern.indexOf("HH") : pattern.indexOf("hh");
  const split = hour >= 0 ? hour : pattern.length;
  const datePart = pattern.slice(0, split);
  const timePart = pattern.slice(split);
  const dateTokens = [
    ["YYYY", String(date.getFullYear())],
    ["yyyy", String(date.getFullYear())],
    ["YY", pad(date.getFullYear() % 100)],
    ["yy", pad(date.getFullYear() % 100)],
    ["DD", pad(date.getDate())],
    ["dd", pad(date.getDate())],
    ["MM", pad(date.getMonth() + 1)],
    ["mm", pad(date.getMonth() + 1)],
  ];
  const timeTokens = [
    ["HH", pad(date.getHours())],
    ["hh", pad(date.getHours())],
    ["mm", pad(date.getMinutes())],
    ["ss", pad(date.getSeconds())],
  ];
  return safeStamp(`${replaceTokens(datePart, dateTokens)}${replaceTokens(timePart, timeTokens)}`);
}

/**
 * @param {string} pattern
 * @param {Date} [date]
 * @returns {string}
 */
export function sampleNoteFile(pattern, date = new Date(2026, 11, 1, 16, 10, 41)) {
  const stamp = formatStamp(pattern, date) || "note";
  return `${stamp}.md`;
}
