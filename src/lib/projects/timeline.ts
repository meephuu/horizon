// The project Activity tab (design/project-activity.html): one project's log.jsonl and git commits as a
// timeline grouped by day, with each Claude session as one row that unfolds into the tasks it changed and the
// files it edited, plus this week's numbers for the side panel.
import { addDays, shortDate, toISODate } from "@/lib/dates";
import { completedPerWeek, FIELD_LABEL, joinWords, STATUS_WORD, weekStart, type LogEvent } from "./activity";
import { SESSION_STALE_MS, type Source, type TaskField } from "./changes";

/** A commit from `git log` (src-tauri/src/git.rs). */
export interface Commit {
  hash: string;
  short: string;
  /** ms since 1970. */
  time: number;
  author: string;
  subject: string;
  files: number;
  added: number;
  removed: number;
}

export type TimelineFilter = Source | "all" | "git";

export type LineIcon = "ticked" | "started" | "completed" | "reopened" | "cancelled" | "added" | "deleted" | "edited" | "milestone";

/** One task or milestone change, worded to follow "You" / "Claude" (or stand alone with a capital). */
export interface TaskLine {
  t: number;
  source: Source;
  icon: LineIcon;
  /** "completed", "ticked", "changed the priority of"… */
  verb: string;
  /** The task, subtask or milestone title (shown brighter). */
  subject: string;
  /** Quieter text after the subject: "in Parser", "to v0.1", "to active". */
  after?: string;
  /** Deleted / cancelled: the subject is struck through. */
  struck?: boolean;
  /** The task, to open it in the drawer. */
  task?: { id?: string; title: string };
}

export interface SessionFile {
  path: string;
  edits: number;
  /** Line counts, when the hook logged them. */
  added?: number;
  removed?: number;
}

export interface SessionRow {
  kind: "session";
  id: string;
  /** Sort key: when it started. */
  t: number;
  start: number;
  /** Its end, or now while it's live. */
  end: number;
  live: boolean;
  /** The task it was mostly about: the one it started, else the first it touched. */
  focus?: string;
  /** The same task, to find it in the roadmap. */
  focusTask?: { id?: string; title: string };
  /** Newest first. */
  tasks: TaskLine[];
  /** Distinct tasks touched. */
  taskCount: number;
  /** Most changed first. */
  files: SessionFile[];
}

export interface EventRow {
  kind: "event";
  t: number;
  line: TaskLine;
}

export interface CommitRow {
  kind: "commit";
  t: number;
  commit: Commit;
}

export type TimelineRow = SessionRow | EventRow | CommitRow;

export interface TimelineDay {
  /** Local YYYY-MM-DD. */
  day: string;
  /** Newest first. */
  rows: TimelineRow[];
}

const STATUS_VERB: Record<string, [LineIcon, string]> = {
  todo: ["reopened", "reopened"],
  in_progress: ["started", "started"],
  done: ["completed", "completed"],
  cancelled: ["cancelled", "cancelled"],
};

/** A log event as a line, or null for events that aren't task or milestone changes. */
export function taskLine(e: LogEvent): TaskLine | null {
  const title = e.title ?? "a task";
  const base = { t: e.t, source: e.source, task: { id: e.taskId, title } };
  switch (e.type) {
    case "task_status": {
      const [icon, verb] = STATUS_VERB[e.to ?? ""] ?? [];
      if (!icon) return null;
      if (e.to === "todo" && e.from !== "done" && e.from !== "cancelled") return { ...base, icon: "reopened", verb: "moved back to Todo", subject: title };
      return { ...base, icon, verb, subject: title, struck: e.to === "cancelled" };
    }
    case "subtask_done":
      return e.subtask ? { ...base, icon: "ticked", verb: "ticked", subject: e.subtask, after: `in ${title}` } : null;
    case "task_added":
      return { ...base, icon: "added", verb: "added", subject: title, after: e.milestone ? `to ${e.milestone}` : undefined };
    case "task_deleted":
      return { t: e.t, source: e.source, icon: "deleted", verb: "deleted", subject: title, struck: true };
    case "task_edited": {
      const fields = (e.fields ?? []).filter((f): f is TaskField => f in FIELD_LABEL);
      if (!fields.length) return null;
      return { ...base, icon: "edited", verb: `changed ${joinWords(fields.map((f) => FIELD_LABEL[f]))} of`, subject: title };
    }
    case "milestone_changed": {
      const m = { t: e.t, source: e.source, icon: "milestone" as const, subject: title };
      switch (e.change) {
        case "added":
          return { ...m, verb: "added milestone" };
        case "removed":
          return { ...m, verb: "removed milestone", struck: true };
        case "renamed":
          return { ...m, verb: "renamed milestone", subject: e.from ?? title, after: `to ${e.to ?? title}` };
        case "status":
          return { ...m, verb: "set", after: `to ${STATUS_WORD[e.to ?? ""] ?? e.to ?? "?"}` };
        case "due":
          return e.to ? { ...m, verb: "set the due date of", after: `to ${shortDate(e.to)}` } : { ...m, verb: "removed the due date of" };
        default:
          return null;
      }
    }
    default:
      return null;
  }
}

/** The same edit saved again and again (the description saving while you type) shows once: the last one. */
const FOLD_MS = 30 * 60 * 1000;
function foldEdits(lines: TaskLine[]): TaskLine[] {
  const out: TaskLine[] = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    const same =
      prev &&
      line.icon === "edited" &&
      prev.icon === "edited" &&
      prev.source === line.source &&
      prev.verb === line.verb &&
      prev.subject === line.subject &&
      line.t - prev.t <= FOLD_MS;
    if (same) out[out.length - 1] = line;
    else out.push(line);
  }
  return out;
}

interface SessionAcc {
  id: string;
  start?: number;
  end?: number;
  first: number;
  last: number;
  events: LogEvent[];
}

/** Claude sessions with something in them (VS Code opens two at once; the empty one is noise). */
export function sessions(events: LogEvent[], now: number): SessionRow[] {
  const acc = new Map<string, SessionAcc>();
  for (const e of events) {
    if (e.source !== "claude" || !e.sessionId) continue;
    const s = acc.get(e.sessionId) ?? { id: e.sessionId, first: e.t, last: e.t, events: [] };
    s.first = Math.min(s.first, e.t);
    s.last = Math.max(s.last, e.t);
    if (e.type === "session_start") s.start ??= e.t;
    else if (e.type === "session_end") s.end = e.t;
    else s.events.push(e);
    acc.set(e.sessionId, s);
  }
  const out: SessionRow[] = [];
  for (const s of acc.values()) {
    if (!s.events.length) continue;
    const live = s.end === undefined && now - s.last <= SESSION_STALE_MS;
    const start = s.start ?? s.first;
    const files = new Map<string, SessionFile>();
    for (const e of s.events) {
      if (e.type !== "file_changed" || !e.path) continue;
      const f = files.get(e.path) ?? { path: e.path, edits: 0 };
      f.edits++;
      if (e.added !== undefined || e.removed !== undefined) {
        f.added = (f.added ?? 0) + (e.added ?? 0);
        f.removed = (f.removed ?? 0) + (e.removed ?? 0);
      }
      files.set(e.path, f);
    }
    const lines = foldEdits(s.events.flatMap((e) => taskLine(e) ?? []));
    const focusTask = (lines.find((l) => l.icon === "started" && l.task) ?? lines.find((l) => l.task))?.task;
    const touched = new Set(lines.flatMap((l) => (l.task ? [l.task.id ?? `title:${l.task.title}`] : [])));
    out.push({
      kind: "session",
      id: s.id,
      t: start,
      start,
      end: s.end ?? (live ? now : s.last),
      live,
      focus: focusTask?.title,
      focusTask,
      tasks: [...lines].reverse(),
      taskCount: touched.size,
      files: [...files.values()].sort(
        (a, b) => (b.added ?? 0) + (b.removed ?? 0) - ((a.added ?? 0) + (a.removed ?? 0)) || b.edits - a.edits || a.path.localeCompare(b.path),
      ),
    });
  }
  return out;
}

/**
 * The timeline from `since` (ms) to now, grouped by local day, newest first. Task changes made during a
 * Claude session sit inside its row; everything else is a row of its own. Commits only show under All and Git.
 */
export function timeline(events: LogEvent[], commits: Commit[], now: number, since: number, filter: TimelineFilter): TimelineDay[] {
  const rows: TimelineRow[] = [];
  if (filter === "all" || filter === "claude") rows.push(...sessions(events, now));
  if (filter !== "git") {
    const loose = events.filter((e) => !(e.source === "claude" && e.sessionId) && (filter === "all" || e.source === filter));
    for (const line of foldEdits(loose.flatMap((e) => taskLine(e) ?? []))) rows.push({ kind: "event", t: line.t, line });
  }
  if (filter === "all" || filter === "git") for (const commit of commits) rows.push({ kind: "commit", t: commit.time, commit });

  const days = new Map<string, TimelineRow[]>();
  for (const row of rows) {
    if (row.t < since || row.t > now + 60_000) continue;
    const day = toISODate(new Date(row.t));
    days.set(day, [...(days.get(day) ?? []), row]);
  }
  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([day, list]) => ({ day, rows: list.sort((a, b) => b.t - a.t) }));
}

/** Local midnight `days - 1` days before today: the start of a range that shows `days` days, today included. */
export function rangeStart(now: number, days: number): number {
  const [y, m, d] = addDays(toISODate(new Date(now)), -(days - 1)).split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
}

/** The live Claude session with the most in it, for the "Claude is working" banner. */
export function liveSessionRow(events: LogEvent[], now: number): SessionRow | null {
  const live = sessions(events, now).filter((s) => s.live);
  return live.sort((a, b) => b.files.length + b.taskCount - (a.files.length + a.taskCount) || b.start - a.start)[0] ?? null;
}

// ── This week (side panel) ─────────────────────────────────────────────────

export interface WeekStats {
  /** Local midnight of Monday. */
  start: number;
  sessions: number;
  /** Claude session time this week, ms. */
  claudeMs: number;
  /** Claude minutes per day, Monday first. */
  perDay: number[];
  done: { claude: number; user: number };
  /** Distinct files Claude changed. */
  files: number;
  /** Most changed files (edit count, then lines changed), at most 5. */
  topFiles: { path: string; edits: number }[];
}

const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

export function weekStats(events: LogEvent[], now: number): WeekStats {
  const start = weekStart(now);
  const dayStarts = Array.from({ length: 8 }, (_, i) => {
    const d = new Date(start);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + i).getTime();
  });
  const end = dayStarts[7];
  const perDayMs = Array(7).fill(0) as number[];
  let count = 0;
  for (const s of sessions(events, now)) {
    if (overlap(s.start, s.end, start, end) === 0 && !(s.start >= start && s.start < end)) continue;
    count++;
    for (let i = 0; i < 7; i++) perDayMs[i] += overlap(s.start, s.end, dayStarts[i], dayStarts[i + 1]);
  }
  // Edit count and lines changed per file; the lines break ties between files edited as often.
  const edits = new Map<string, number>();
  const lines = new Map<string, number>();
  for (const e of events) {
    if (e.type === "file_changed" && e.path && e.t >= start && e.t < end) {
      edits.set(e.path, (edits.get(e.path) ?? 0) + 1);
      lines.set(e.path, (lines.get(e.path) ?? 0) + (e.added ?? 0) + (e.removed ?? 0));
    }
  }
  const [week] = completedPerWeek([{ path: "", events }], now, 1);
  return {
    start,
    sessions: count,
    claudeMs: perDayMs.reduce((a, b) => a + b, 0),
    perDay: perDayMs.map((ms) => Math.round(ms / 60_000)),
    done: { claude: week.claude, user: week.user },
    files: edits.size,
    topFiles: [...edits.entries()]
      .map(([path, n]) => ({ path, edits: n }))
      .sort((a, b) => b.edits - a.edits || (lines.get(b.path) ?? 0) - (lines.get(a.path) ?? 0) || a.path.localeCompare(b.path))
      .slice(0, 5),
  };
}

// ── All projects (the Activity page) ───────────────────────────────────────

/** A timeline row and the project it belongs to. */
export interface ProjectRow {
  path: string;
  row: TimelineRow;
}

export interface ProjectTimelineDay {
  day: string;
  /** Newest first. */
  rows: ProjectRow[];
}

/** Several projects' timelines (see `timeline`) as one, grouped by local day, newest first. */
export function projectsTimeline(
  sources: { path: string; events: LogEvent[]; commits: Commit[] }[],
  now: number,
  since: number,
  filter: TimelineFilter,
): ProjectTimelineDay[] {
  const days = new Map<string, ProjectRow[]>();
  for (const s of sources)
    for (const d of timeline(s.events, s.commits, now, since, filter))
      days.set(d.day, [...(days.get(d.day) ?? []), ...d.rows.map((row) => ({ path: s.path, row }))]);
  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([day, rows]) => ({ day, rows: rows.sort((a, b) => b.row.t - a.row.t) }));
}
