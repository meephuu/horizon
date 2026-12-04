// Small pieces of roadmap.md syntax shared by the parser and the writer.
import type { Milestone, MilestoneStatus, Priority, Subtask, Task, TaskStatus } from "./types";

export const TASK_RE = /^([ \t]*)([-*+])[ \t]+\[(.)\](?:[ \t]+(.*?))?[ \t]*$/;
export const MILESTONE_RE = /^##[ \t]+(.*?)[ \t]*$/;
export const FENCE_RE = /^[ \t]*(`{3,}|~{3,})/;

const ATTR_RE = /^(.*?)[ \t]*\{([^{}]*)\}[ \t]*$/;
const TOKEN_RE = /^(#[\w-]+|[A-Za-z][\w-]*:\S*)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const STATUS_BY_CHAR: Record<string, TaskStatus> = {
  " ": "todo",
  "/": "in_progress",
  x: "done",
  X: "done",
  "-": "cancelled",
};

export const CHAR_BY_STATUS: Record<TaskStatus, string> = {
  todo: " ",
  in_progress: "/",
  done: "x",
  cancelled: "-",
};

export const PRIORITIES: readonly Priority[] = ["high", "medium", "low"];
export const MILESTONE_STATUSES: readonly MilestoneStatus[] = ["active", "planned", "done"];

/**
 * Splits `Title {#t1 priority:high}` into the title and the attribute tokens.
 * Braces only count as attributes when every token inside looks like `#id` or `key:value`,
 * so a title such as "Prompt with {name} placeholder" stays whole.
 */
export function splitAttrs(text: string): { title: string; tokens: string[] | null } {
  const m = ATTR_RE.exec(text);
  if (!m) return { title: text, tokens: null };
  const tokens = m[2].trim().split(/\s+/).filter(Boolean);
  if (!tokens.every((t) => TOKEN_RE.test(t))) return { title: text, tokens: null };
  return { title: m[1], tokens };
}

export function isValidDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

/** Visual width of leading whitespace (a tab counts as 4). */
export function indentWidth(s: string): number {
  let w = 0;
  for (const ch of s) {
    if (ch === " ") w += 1;
    else if (ch === "\t") w += 4;
    else break;
  }
  return w;
}

export function leadingWhitespace(s: string): string {
  return /^[ \t]*/.exec(s)![0];
}

function attrBlock(tokens: string[]): string {
  return tokens.length ? ` {${tokens.join(" ")}}` : "";
}

// Fingerprints: if these still match what was parsed, the original line is written back.

export const taskSig = (t: Task): string =>
  JSON.stringify([t.id, t.title, t.status, t.priority, t.due, t.tags, t.extra, t.indent, t.bullet]);

export const milestoneSig = (m: Milestone): string =>
  JSON.stringify([m.id, m.title, m.status, m.start, m.due, m.extra]);

export const subtaskSig = (s: Subtask): string => JSON.stringify([s.title, s.done, s.indent, s.bullet]);

export const descSig = (text: string): string => JSON.stringify([text]);

// Line writers for changed or new nodes. Attribute order: #id, status/priority, start, due, tags, unknown.

export function formatTask(t: Task): string {
  const tokens: string[] = [];
  if (t.id) tokens.push(`#${t.id}`);
  if (t.priority) tokens.push(`priority:${t.priority}`);
  if (t.due) tokens.push(`due:${t.due}`);
  if (t.tags.length) tokens.push(`tags:${t.tags.join(",")}`);
  tokens.push(...t.extra);
  return `${t.indent}${t.bullet} [${CHAR_BY_STATUS[t.status]}] ${t.title}${attrBlock(tokens)}`;
}

export function formatMilestone(m: Milestone): string {
  const tokens: string[] = [];
  if (m.id) tokens.push(`#${m.id}`);
  if (m.status) tokens.push(`status:${m.status}`);
  if (m.start) tokens.push(`start:${m.start}`);
  if (m.due) tokens.push(`due:${m.due}`);
  tokens.push(...m.extra);
  return `## ${m.title}${attrBlock(tokens)}`;
}

export function formatSubtask(s: Subtask): string {
  return `${s.indent}${s.bullet} [${s.done ? "x" : " "}] ${s.title}`;
}
