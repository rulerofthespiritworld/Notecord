export function replyDraft(note, existing = "") {
  const lines = note.content.trim().split("\n");
  const quote = lines.map((line) => `> ${line}`).join("\n");
  return `${quote}\n\n${existing}`;
}
