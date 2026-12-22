// The CLAUDE.md rule block (docs/SPEC.md → 4.1). Horizon only ever touches the lines between the
// two markers (and the blank line it put before them), so the rest of the file stays exactly as it was.

export const RULES_START = "<!-- horizon:start -->";
export const RULES_END = "<!-- horizon:end -->";

export const RULES_LINES = [
  RULES_START,
  "## Project roadmap (managed with Horizon)",
  "This project's roadmap lives in `.horizon/roadmap.md`. While you work:",
  "- When you start a task, change its checkbox to `[/]`. When it's finished, change it to `[x]`.",
  "- Tick subtasks as you complete them.",
  "- If you discover new work, add it as a new task or subtask under the right milestone",
  "  (leave out the `{#id}`, Horizon assigns one).",
  "- Don't rewrite or reorder tasks you're not working on.",
  "- Follow the format described at the top of `.horizon/roadmap.md`.",
  "- If `.horizon/notes.md` exists, read it for decisions and context. When a decision is made that later work",
  "  should know about, add a note there: `## YYYY-MM-DD · Title`, newest first, then the reason in a few lines.",
  RULES_END,
];

/** What CLAUDE.md should contain: `text: null` means no file. Errors when the markers are broken. */
export type RulesResult = { ok: true; text: string | null } | { ok: false; error: string };

/** Where the block is, or why it can't be found safely. */
function findBlock(lines: string[]): { start: number; end: number } | null | string {
  const starts = lines.flatMap((l, i) => (l.trim() === RULES_START ? [i] : []));
  const ends = lines.flatMap((l, i) => (l.trim() === RULES_END ? [i] : []));
  if (starts.length === 0 && ends.length === 0) return null;
  if (starts.length > 1 || ends.length > 1) return "CLAUDE.md has more than one Horizon block. Remove the extra one by hand.";
  if (starts.length !== 1 || ends.length !== 1 || ends[0] < starts[0])
    return `CLAUDE.md has a broken Horizon block (a "${starts.length ? RULES_END : RULES_START}" line is missing). Fix it by hand.`;
  return { start: starts[0], end: ends[0] };
}

/** CLAUDE.md with the rule block put in or brought up to date (`on`), or taken out (`!on`). */
export function withRules(text: string | null, on: boolean): RulesResult {
  if (text === null) return { ok: true, text: on ? RULES_LINES.join("\n") + "\n" : null };

  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const block = findBlock(lines);
  if (typeof block === "string") return { ok: false, error: block };

  if (on) {
    if (block) {
      lines.splice(block.start, block.end - block.start + 1, ...RULES_LINES);
      return { ok: true, text: lines.join(eol) };
    }
    if (text.trim() === "") return { ok: true, text: RULES_LINES.join(eol) + eol };
    const base = /\r?\n$/.test(text) ? text : text + eol;
    return { ok: true, text: base + eol + RULES_LINES.join(eol) + eol };
  }

  if (!block) return { ok: true, text };
  let from = block.start;
  if (from > 0 && lines[from - 1].trim() === "") from--;
  lines.splice(from, block.end - from + 1);
  const result = lines.join(eol);
  // Only Horizon's block was in it, so the file was Horizon's.
  return { ok: true, text: result.trim() === "" ? null : result };
}
