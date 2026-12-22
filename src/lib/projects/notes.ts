// Notes (docs/SPEC.md → 5.9): `.horizon/notes.md`, a project's decisions, ideas and context, in dated entries that you
// and Claude both read and write. Every edit changes only its own entry's lines; the rest stays byte for byte.
//
//   ## 2026-12-23 · Why we store notes as Markdown
//   Any text, until the next dated heading.

export interface Note {
  /** YYYY-MM-DD */
  date: string;
  /** May be empty. */
  title: string;
  body: string;
}

export const NOTES_HEADER = `# Notes

<!--
Decisions, ideas and context for this project (managed by Horizon; Claude reads and writes it too).
Each note starts with a dated heading, newest first:
  ## YYYY-MM-DD · Title
Everything until the next dated heading belongs to it.
-->
`;

const HEADING = /^## (\d{4}-\d{2}-\d{2})(?:(?:\s*[·:–—-]\s*|\s+)(.*?))?\s*$/;
/** An HTML comment that goes on past its line: dated headings inside it don't count. */
const opensComment = (line: string) => /^\s*<!--/.test(line) && !line.includes("-->");
const FENCE = /^\s{0,3}(```|~~~)/;

interface Entry extends Note {
  /** First line (the heading) and the line after its last one. */
  from: number;
  to: number;
}

const splitLines = (text: string) => text.split(/\r?\n/);
const eolOf = (text: string) => (text.includes("\r\n") ? "\r\n" : "\n");

function entries(text: string): Entry[] {
  const lines = splitLines(text);
  const out: Entry[] = [];
  let fence: string | null = null;
  let comment = false;
  lines.forEach((line, i) => {
    // A dated heading inside a code block or an HTML comment (like the one at the top) is only text.
    if (comment) {
      if (line.includes("-->")) comment = false;
      return;
    }
    const mark = FENCE.exec(line)?.[1];
    if (mark) {
      if (fence === null) fence = mark;
      else if (fence === mark) fence = null;
      return;
    }
    if (fence !== null) return;
    if (opensComment(line)) {
      comment = true;
      return;
    }
    const m = HEADING.exec(line);
    if (!m) return;
    if (out.length) out[out.length - 1].to = i;
    out.push({ date: m[1], title: m[2] ?? "", body: "", from: i, to: lines.length });
  });
  for (const e of out) {
    e.body = lines
      .slice(e.from + 1, e.to)
      .join("\n")
      .replace(/^(\s*\n)+/, "")
      .trimEnd();
  }
  return out;
}

const plain = ({ date, title, body }: Note): Note => ({ date, title, body });

/** The notes, newest first; ones from the same day keep the file's order. */
export function parseNotes(text: string | null): Note[] {
  return entries(text ?? "")
    .map(plain)
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** A body that can't be read as another note, or swallow the ones after it. */
function safeBody(body: string): string[] {
  const lines = splitLines(body.trim());
  let fence: string | null = null;
  const out = lines.map((line) => {
    const mark = FENCE.exec(line)?.[1];
    if (mark) {
      if (fence === null) fence = mark;
      else if (fence === mark) fence = null;
      return line;
    }
    if (fence !== null) return line;
    // Inside a note, a dated heading is one level down.
    if (HEADING.test(line)) return `#${line}`;
    return opensComment(line) ? line.replace("<!--", "<! --") : line;
  });
  if (fence !== null) out.push(fence);
  return out;
}

function noteLines(note: Note): string[] {
  const title = note.title.replace(/\s+/g, " ").trim();
  const body = safeBody(note.body);
  return [`## ${note.date}${title ? ` · ${title}` : ""}`, ...(body.join("").trim() ? ["", ...body] : []), ""];
}

/** notes.md with a new note first. `null` (no file yet) starts one. */
export function addNote(text: string | null, note: Note): string {
  const base = text === null || !text.trim() ? NOTES_HEADER : text;
  const eol = eolOf(base);
  const lines = splitLines(base);
  const at = entries(base)[0]?.from ?? lines.length;
  const before = lines.slice(0, at);
  while (before.length && !before[before.length - 1].trim()) before.pop();
  const after = lines.slice(at);
  const all = [...before, ...(before.length ? [""] : []), ...noteLines(note), ...after];
  while (all.length > 1 && !all[all.length - 1].trim()) all.pop();
  return all.join(eol) + eol;
}

export class NoteGoneError extends Error {
  constructor() {
    super("That note was changed or removed outside Horizon, so nothing was saved. The list below is up to date.");
  }
}

/** Finds a note by what it says: line numbers may have moved since it was shown. */
function find(text: string, note: Note): Entry {
  const hit = entries(text).find((e) => e.date === note.date && e.title === note.title && e.body === note.body);
  if (!hit) throw new NoteGoneError();
  return hit;
}

/** Replaces a note (its date stays unless `next` changes it), in place. Throws `NoteGoneError` when it isn't there any more. */
export function editNote(text: string, note: Note, next: Note): string {
  const hit = find(text, note);
  const eol = eolOf(text);
  const lines = splitLines(text);
  const after = lines.slice(hit.to);
  const all = [...lines.slice(0, hit.from), ...noteLines(next), ...after];
  while (all.length > 1 && !all[all.length - 1].trim()) all.pop();
  return all.join(eol) + eol;
}

export function deleteNote(text: string, note: Note): string {
  const hit = find(text, note);
  const eol = eolOf(text);
  const lines = splitLines(text);
  const all = [...lines.slice(0, hit.from), ...lines.slice(hit.to)];
  while (all.length > 1 && !all[all.length - 1].trim()) all.pop();
  return all.join(eol) + eol;
}
