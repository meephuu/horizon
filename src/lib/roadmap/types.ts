// Data model for `.horizon/roadmap.md` (format: docs/SPEC.md → 3.1).
//
// Round-trip safety: every node that came from the file keeps its original line in `src`.
// When the file is written back, a node whose fields are unchanged is written as that exact
// original line. Only nodes you changed (or created) are re-generated. Anything the parser
// doesn't understand is kept as a `RawLine` and written back byte for byte.

export type TaskStatus = "todo" | "in_progress" | "done" | "cancelled";
export type MilestoneStatus = "active" | "planned" | "done";
export type Priority = "high" | "medium" | "low";

/** Where a node came from in the file. Missing on nodes created in the app. */
export interface Source {
  /** 1-based line number in the file. */
  line: number;
  /** The exact original line (no line ending). */
  raw: string;
  /** Fingerprint of the fields at parse time. If it still matches, `raw` is written back. */
  sig: string;
}

/** A line Horizon doesn't model (headings, paragraphs, comments, code, blank lines…). Kept as is. */
export interface RawLine {
  kind: "raw";
  text: string;
  line?: number;
}

/** One indented plain line under a task. `text` has the task's child indent removed. */
export interface DescLine {
  kind: "desc";
  text: string;
  src?: Source;
}

export interface Subtask {
  kind: "subtask";
  title: string;
  done: boolean;
  indent: string;
  bullet: string;
  src?: Source;
}

export type TaskBodyItem = Subtask | DescLine | RawLine;

export interface Task {
  kind: "task";
  id?: string;
  title: string;
  status: TaskStatus;
  /** Not written in the file means medium (see `taskPriority`). */
  priority?: Priority;
  /** YYYY-MM-DD */
  due?: string;
  tags: string[];
  /** Attribute tokens Horizon doesn't know (e.g. `estimate:2h`), kept in order. */
  extra: string[];
  indent: string;
  bullet: string;
  /** Indent used for description lines and subtasks. */
  childIndent: string;
  body: TaskBodyItem[];
  src?: Source;
}

export type MilestoneItem = Task | RawLine;

export interface Milestone {
  kind: "milestone";
  id?: string;
  title: string;
  /** Not written in the file means planned (see `milestoneStatus`). */
  status?: MilestoneStatus;
  /** YYYY-MM-DD. When work on the milestone began; the start of the Dashboard's horizon line. */
  start?: string;
  due?: string;
  extra: string[];
  items: MilestoneItem[];
  src?: Source;
}

export interface Issue {
  line: number;
  severity: "error" | "warning";
  message: string;
}

export interface Roadmap {
  bom: boolean;
  eol: "\n" | "\r\n";
  /** Only set when the file mixes line endings: the ending after each original line, in order. */
  lineEols?: string[];
  finalNewline: boolean;
  /** Everything before the first `##` milestone (title, notes about the format…). */
  preamble: RawLine[];
  milestones: Milestone[];
  /** Problems found while parsing. Any `error` makes the roadmap read-only. */
  issues: Issue[];
}

export const taskPriority = (t: Task): Priority => t.priority ?? "medium";
export const milestoneStatus = (m: Milestone): MilestoneStatus => m.status ?? "planned";
export const isReadOnly = (r: Roadmap): boolean => r.issues.some((i) => i.severity === "error");
