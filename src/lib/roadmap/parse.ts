import type { Issue, Milestone, RawLine, Roadmap, Subtask, Task } from "./types";
import {
  FENCE_RE,
  MILESTONE_RE,
  MILESTONE_STATUSES,
  PRIORITIES,
  STATUS_BY_CHAR,
  TASK_RE,
  descSig,
  indentWidth,
  isValidDate,
  leadingWhitespace,
  milestoneSig,
  splitAttrs,
  subtaskSig,
  taskSig,
} from "./syntax";

/** A task line indented this much or more (outside a task) is not a top-level task. */
const MAX_TASK_INDENT = 3;

type Block = { kind: "fence"; marker: string } | { kind: "comment" };

/**
 * Parses roadmap.md. Never throws: anything it doesn't understand is kept as raw lines,
 * and problems are reported in `issues` with their line number.
 */
export function parseRoadmap(source: string): Roadmap {
  const bom = source.startsWith("﻿");
  const text = bom ? source.slice(1) : source;
  const eol = detectEol(text);
  const finalNewline = /\r?\n$/.test(text);
  const lines = text.split(/\r?\n/);
  if (finalNewline) lines.pop();
  // Files with mixed line endings keep each line's own ending.
  const endings = text.match(/\r?\n/g) ?? [];
  const lineEols = endings.some((e) => e !== eol) ? endings : undefined;

  const issues: Issue[] = [];
  const preamble: RawLine[] = [];
  const milestones: Milestone[] = [];
  const seenIds = new Map<string, number>();

  let milestone: Milestone | null = null;
  let task: Task | null = null;
  /** Indent width of the first subtask of the current task. */
  let subtaskWidth: number | null = null;
  /** An open code fence or HTML comment, and whether it sits inside the current task. */
  let block: (Block & { inTask: boolean }) | null = null;

  const raw = (text: string, line: number): RawLine => ({ kind: "raw", text, line });
  const pushRaw = (r: RawLine) => (milestone ? milestone.items.push(r) : preamble.push(r));

  const claimId = (id: string, line: number) => {
    const first = seenIds.get(id);
    if (first !== undefined) {
      issues.push({ line, severity: "error", message: `Duplicate ID #${id} (first used on line ${first})` });
    } else {
      seenIds.set(id, line);
    }
  };

  /** True if `lines[i]` (inside a task) still belongs to that task's body. */
  const inTaskBody = (i: number, t: Task): boolean => {
    const width = indentWidth(t.indent);
    const line = lines[i];
    if (line.trim() !== "") return indentWidth(line) > width;
    // A blank line belongs to the task only if the next non-blank line is indented under it.
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j].trim() === "") continue;
      return indentWidth(lines[j]) > width;
    }
    return false;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNo = i + 1;

    // Inside a code fence or HTML comment: keep every line as is.
    if (block) {
      const r = raw(line, lineNo);
      if (block.inTask && task) task.body.push(r);
      else pushRaw(r);
      if (block.kind === "fence" ? closesFence(line, block.marker) : line.includes("-->")) block = null;
      continue;
    }

    if (task && inTaskBody(i, task)) {
      const opened = opensBlock(line);
      if (opened) {
        task.body.push(raw(line, lineNo));
        block = { ...opened, inTask: true };
        continue;
      }
      const m = TASK_RE.exec(line);
      const width = indentWidth(line);
      if (m && (subtaskWidth === null || width <= subtaskWidth)) {
        if (subtaskWidth === null) {
          subtaskWidth = width;
          task.childIndent = m[1];
        }
        const sub: Subtask = {
          kind: "subtask",
          title: m[4] ?? "",
          done: m[3] === "x" || m[3] === "X",
          indent: m[1],
          bullet: m[2],
        };
        sub.src = { line: lineNo, raw: line, sig: subtaskSig(sub) };
        task.body.push(sub);
      } else if (m) {
        // A checkbox nested under a subtask: not part of the model, keep it.
        task.body.push(raw(line, lineNo));
      } else {
        if (line.trim() !== "" && subtaskWidth === null && !task.body.some((b) => b.kind === "desc" && b.text !== "")) {
          task.childIndent = leadingWhitespace(line);
        }
        const text = stripIndent(line, task.childIndent);
        task.body.push({ kind: "desc", text, src: { line: lineNo, raw: line, sig: descSig(text) } });
      }
      continue;
    }
    task = null;
    subtaskWidth = null;

    const opened = opensBlock(line);
    if (opened) {
      pushRaw(raw(line, lineNo));
      block = { ...opened, inTask: false };
      continue;
    }

    const h = MILESTONE_RE.exec(line);
    if (h) {
      milestone = parseMilestone(h[1], line, lineNo, issues, claimId);
      milestones.push(milestone);
      continue;
    }

    const m = TASK_RE.exec(line);
    if (m && indentWidth(m[1]) <= MAX_TASK_INDENT) {
      if (!milestone) {
        issues.push({
          line: lineNo,
          severity: "warning",
          message: "Task is above the first milestone, so it isn't shown. Move it under a ## milestone.",
        });
        pushRaw(raw(line, lineNo));
        continue;
      }
      const status = STATUS_BY_CHAR[m[3]];
      if (!status) {
        issues.push({
          line: lineNo,
          severity: "error",
          message: `Unknown task status [${m[3]}]. Use [ ], [/], [x] or [-].`,
        });
        pushRaw(raw(line, lineNo));
        continue;
      }
      task = parseTask(m, status, line, lineNo, issues, claimId);
      milestone.items.push(task);
      continue;
    }

    pushRaw(raw(line, lineNo));
  }

  if (block) {
    issues.push({
      line: lines.length,
      severity: "warning",
      message: block.kind === "fence" ? "A code block is never closed." : "An HTML comment is never closed.",
    });
  }

  return { bom, eol, lineEols, finalNewline, preamble, milestones, issues };
}

function detectEol(text: string): Roadmap["eol"] {
  const i = text.indexOf("\n");
  return i > 0 && text[i - 1] === "\r" ? "\r\n" : "\n";
}

function opensBlock(line: string): Block | null {
  const f = FENCE_RE.exec(line);
  if (f) return { kind: "fence", marker: f[1] };
  const start = line.lastIndexOf("<!--");
  if (start !== -1 && !line.slice(start).includes("-->")) return { kind: "comment" };
  return null;
}

function closesFence(line: string, marker: string): boolean {
  const t = line.trim();
  return t.length >= marker.length && t[0] === marker[0] && /^(`+|~+)$/.test(t);
}

function stripIndent(line: string, indent: string): string {
  if (line.trim() === "") return "";
  return line.startsWith(indent) ? line.slice(indent.length) : line.trimStart();
}

type ClaimId = (id: string, line: number) => void;

function parseMilestone(text: string, line: string, lineNo: number, issues: Issue[], claimId: ClaimId): Milestone {
  const { title, tokens } = splitAttrs(text);
  const m: Milestone = { kind: "milestone", title, extra: [], items: [] };
  for (const tok of tokens ?? []) {
    if (tok.startsWith("#") && !m.id) {
      m.id = tok.slice(1);
      claimId(m.id, lineNo);
      continue;
    }
    const [key, value] = splitToken(tok);
    if (key === "status") {
      if ((MILESTONE_STATUSES as readonly string[]).includes(value)) m.status = value as Milestone["status"];
      else issues.push({ line: lineNo, severity: "error", message: `Unknown milestone status "${value}". Use active, planned or done.` });
    } else if (key === "due" || key === "start") {
      if (isValidDate(value)) m[key] = value;
      else issues.push({ line: lineNo, severity: "error", message: `"${value}" isn't a date. Use YYYY-MM-DD.` });
    } else {
      m.extra.push(tok);
    }
  }
  m.src = { line: lineNo, raw: line, sig: milestoneSig(m) };
  return m;
}

function parseTask(
  match: RegExpExecArray,
  status: Task["status"],
  line: string,
  lineNo: number,
  issues: Issue[],
  claimId: ClaimId,
): Task {
  const { title, tokens } = splitAttrs(match[4] ?? "");
  const t: Task = {
    kind: "task",
    title,
    status,
    tags: [],
    extra: [],
    indent: match[1],
    bullet: match[2],
    childIndent: `${match[1]}  `,
    body: [],
  };
  for (const tok of tokens ?? []) {
    if (tok.startsWith("#") && !t.id) {
      t.id = tok.slice(1);
      claimId(t.id, lineNo);
      continue;
    }
    const [key, value] = splitToken(tok);
    if (key === "priority") {
      if ((PRIORITIES as readonly string[]).includes(value)) t.priority = value as Task["priority"];
      else issues.push({ line: lineNo, severity: "error", message: `Unknown priority "${value}". Use high, medium or low.` });
    } else if (key === "due") {
      if (isValidDate(value)) t.due = value;
      else issues.push({ line: lineNo, severity: "error", message: `"${value}" isn't a date. Use YYYY-MM-DD.` });
    } else if (key === "tags") {
      t.tags = value.split(",").filter(Boolean);
    } else {
      t.extra.push(tok);
    }
  }
  t.src = { line: lineNo, raw: line, sig: taskSig(t) };
  return t;
}

function splitToken(tok: string): [string, string] {
  const i = tok.indexOf(":");
  return i === -1 ? [tok, ""] : [tok.slice(0, i), tok.slice(i + 1)];
}
