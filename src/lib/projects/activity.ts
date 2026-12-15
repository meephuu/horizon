// Reading `.horizon/log.jsonl` (docs/SPEC.md → 3.1) for the Dashboard's Recent activity and Tasks
// completed cards and the Task drawer's History. Nothing here writes the log (that's changes.ts).
import type { TaskStatus } from "@/lib/roadmap";
import { SESSION_STALE_MS, type Source, type TaskField } from "./changes";

/** One log line, checked loosely: unknown types and extra keys are kept but ignored by the UI. */
export interface LogEvent {
  /** ms since 1970. */
  t: number;
  source: Source;
  type: string;
  sessionId?: string;
  taskId?: string;
  title?: string;
  from?: string;
  to?: string;
  fields?: TaskField[];
  subtask?: string;
  milestone?: string;
  change?: string;
  path?: string;
  /** file_changed: lines added / removed, when the hook could tell (logged since 2026-12-07). */
  added?: number;
  removed?: number;
}

const str = (v: unknown) => (typeof v === "string" ? v : undefined);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** The log's lines as events, oldest first. Broken lines, unknown sources and bad times are skipped. */
export function parseLog(text: string): LogEvent[] {
  const out: LogEvent[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    let raw: Record<string, unknown>;
    try {
      raw = JSON.parse(line);
    } catch {
      continue;
    }
    if (!raw || typeof raw !== "object") continue;
    const t = typeof raw.ts === "string" ? Date.parse(raw.ts) : NaN;
    const source = raw.source === "claude" || raw.source === "user" ? raw.source : null;
    const type = str(raw.type);
    if (Number.isNaN(t) || !source || !type) continue;
    out.push({
      t,
      source,
      type,
      sessionId: str(raw.sessionId),
      taskId: str(raw.taskId),
      title: str(raw.title),
      from: str(raw.from),
      to: str(raw.to),
      fields: Array.isArray(raw.fields) ? (raw.fields.filter((f) => typeof f === "string") as TaskField[]) : undefined,
      subtask: str(raw.subtask),
      milestone: str(raw.milestone),
      change: str(raw.change),
      path: str(raw.path),
      added: num(raw.added),
      removed: num(raw.removed),
    });
  }
  // Two writers (hooks and Horizon) append to the same file, so lines can be a little out of order.
  return out.sort((a, b) => a.t - b.t);
}

// ── Recent activity ────────────────────────────────────────────────────────

export type ActivityKind =
  | "ticked"
  | "started"
  | "completed"
  | "reopened"
  | "cancelled"
  | "added"
  | "deleted"
  | "milestone"
  | "session"
  | "commit";

export interface ActivityItem {
  kind: ActivityKind;
  /** When it happened (a session: its end, or its last activity while it's live). */
  t: number;
  source: Source;
  /** The project's path. */
  path: string;
  /** "Ticked", "Completed", "Session"… */
  verb: string;
  /** The task, subtask or milestone title, or the session's "41 min, 12 files". */
  subject: string;
  /** Shown quietly after the subject: the task a ticked subtask belongs to. */
  context?: string;
  /** For task rows: the task, to open it in the drawer. */
  task?: { id?: string; title: string };
  /** A Claude session that hasn't ended yet. */
  live?: boolean;
  /** A commit's author, shown in place of "You" / "Claude". */
  by?: string;
}

/** What the Dashboard's activity list can show: everything, one side of the log, or only commits. */
export type ActivityFilter = Source | "all" | "git";

/** The fields of a git commit that the activity list needs (see api.Commit). */
export interface CommitLike {
  short: string;
  time: number;
  author: string;
  subject: string;
}

const STATUS_VERB: Record<TaskStatus, [ActivityKind, string]> = {
  todo: ["reopened", "Reopened"],
  in_progress: ["started", "Started"],
  done: ["completed", "Completed"],
  cancelled: ["cancelled", "Cancelled"],
};

const MILESTONE_VERB: Record<string, string> = {
  added: "Added milestone",
  removed: "Removed milestone",
  renamed: "Renamed milestone",
  status: "Milestone",
  due: "Moved the due date of",
};

/** Milestone statuses, as words in a sentence. */
export const STATUS_WORD: Record<string, string> = { planned: "planned", active: "active", done: "done" };
/** Task statuses, as the drawer's Status menu names them. */
export const TASK_STATUS_WORD: Record<string, string> = { todo: "Todo", in_progress: "In progress", done: "Done", cancelled: "Cancelled" };

/** One task or milestone event as a row. Edits and file changes aren't rows (they'd drown the rest). */
function eventItem(e: LogEvent, path: string): ActivityItem | null {
  const title = e.title ?? "a task";
  const task = { id: e.taskId, title };
  const base = { t: e.t, source: e.source, path };
  switch (e.type) {
    case "task_status": {
      const [kind, verb] = STATUS_VERB[e.to as TaskStatus] ?? [];
      if (!kind) return null;
      // Back to Todo from In progress isn't "reopened".
      if (e.to === "todo" && e.from !== "done" && e.from !== "cancelled") return { ...base, kind: "reopened", verb: "Moved back to Todo", subject: title, task };
      return { ...base, kind, verb, subject: title, task };
    }
    case "subtask_done":
      return e.subtask ? { ...base, kind: "ticked", verb: "Ticked", subject: e.subtask, context: title, task } : null;
    case "task_added":
      return { ...base, kind: "added", verb: "Added", subject: title, task };
    case "task_deleted":
      return { ...base, kind: "deleted", verb: "Deleted", subject: title };
    case "milestone_changed": {
      const verb = MILESTONE_VERB[e.change ?? ""];
      if (!verb) return null;
      if (e.change === "status") return { ...base, kind: "milestone", verb: "Set", subject: `${title} to ${STATUS_WORD[e.to ?? ""] ?? e.to}` };
      if (e.change === "renamed") return { ...base, kind: "milestone", verb, subject: `${e.from ?? ""} → ${e.to ?? title}` };
      return { ...base, kind: "milestone", verb, subject: title };
    }
    default:
      return null;
  }
}

/** "41 min", "2h 5m", "under 1 min" */
export function durationText(ms: number): string {
  const min = Math.round(ms / 60_000);
  if (min < 1) return "under 1 min";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

interface SessionInfo {
  start?: number;
  end?: number;
  first: number;
  last: number;
  files: Set<string>;
  /** Anything besides start / end (a file or task change). */
  busy: boolean;
}

/**
 * Claude sessions as rows: "Session · 41 min, 12 files". Sessions with nothing in them are left out
 * (VS Code starts two at once and only one does the work), and so are their start / end lines.
 */
function sessionItems(events: LogEvent[], path: string, now: number): ActivityItem[] {
  const sessions = new Map<string, SessionInfo>();
  for (const e of events) {
    if (e.source !== "claude" || !e.sessionId) continue;
    const s = sessions.get(e.sessionId) ?? { first: e.t, last: e.t, files: new Set<string>(), busy: false };
    s.first = Math.min(s.first, e.t);
    s.last = Math.max(s.last, e.t);
    if (e.type === "session_start") s.start ??= e.t;
    else if (e.type === "session_end") s.end = e.t;
    else s.busy = true;
    if (e.type === "file_changed" && e.path) s.files.add(e.path);
    sessions.set(e.sessionId, s);
  }
  const out: ActivityItem[] = [];
  for (const s of sessions.values()) {
    if (!s.busy) continue;
    const live = s.end === undefined && now - s.last <= SESSION_STALE_MS;
    const from = s.start ?? s.first;
    const to = s.end ?? (live ? now : s.last);
    const files = s.files.size ? `, ${s.files.size} file${s.files.size === 1 ? "" : "s"}` : "";
    out.push({
      kind: "session",
      t: live ? s.last : to,
      source: "claude",
      path,
      verb: live ? "Working" : "Session",
      subject: `${durationText(to - from)}${files}`,
      ...(live ? { live: true } : {}),
    });
  }
  return out;
}

/** A project's log as activity rows, newest first. */
export function activityItems(events: LogEvent[], path: string, now: number): ActivityItem[] {
  const rows = events.flatMap((e) => eventItem(e, path) ?? []);
  return [...rows, ...sessionItems(events, path, now)].sort((a, b) => b.t - a.t);
}

/** The newest `limit` rows across projects, optionally only Claude's or only yours. */
export function recentActivity(
  logs: { path: string; events: LogEvent[] }[],
  now: number,
  filter: ActivityFilter,
  limit: number,
  commits: { path: string; commits: readonly CommitLike[] }[] = [],
): ActivityItem[] {
  const fromLogs = filter === "git" ? [] : logs.flatMap((l) => activityItems(l.events, l.path, now)).filter((i) => filter === "all" || i.source === filter);
  const fromGit = filter === "all" || filter === "git" ? commits.flatMap((c) => c.commits.map((x) => commitItem(x, c.path))) : [];
  return [...fromLogs, ...fromGit].sort((a, b) => b.t - a.t).slice(0, limit);
}

/** A commit as an activity row: "Commit <subject> · <short hash>", by its author. Commits aren't in the log. */
function commitItem(c: CommitLike, path: string): ActivityItem {
  // Git may know the author, not whether Claude wrote it, so it counts as the person's.
  return { kind: "commit", t: c.time, source: "user", path, verb: "Commit", subject: c.subject, context: c.short, by: c.author };
}

// ── Tasks completed ────────────────────────────────────────────────────────

/** Local midnight of the Monday starting the week `ms` is in. */
export function weekStart(ms: number): number {
  const d = new Date(ms);
  const back = (d.getDay() + 6) % 7; // Monday → 0, Sunday → 6
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime();
}

export interface WeekCount {
  /** Local midnight of the week's Monday. */
  start: number;
  claude: number;
  user: number;
}

const taskKeyOf = (e: LogEvent) => e.taskId ?? `title:${(e.title ?? "").trim()}`;

/**
 * Tasks completed per week for the last `weeks` weeks (this week last), by who completed them. A task
 * counts once, in the week it was last marked done, and not at all if it was reopened since (so
 * ticking it by mistake and unticking, or Ctrl+Z, counts nothing).
 */
export function completedPerWeek(logs: { path: string; events: LogEvent[] }[], now: number, weeks: number): WeekCount[] {
  const thisWeek = weekStart(now);
  const starts: number[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    // Step back by calendar days, not 7 × 24 h, so clock changes don't shift the weeks.
    const d = new Date(thisWeek);
    starts.push(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7 * i).getTime());
  }
  const out: WeekCount[] = starts.map((start) => ({ start, claude: 0, user: 0 }));

  for (const { events } of logs) {
    const last = new Map<string, LogEvent>();
    for (const e of events) {
      if (e.type === "task_status") last.set(taskKeyOf(e), e);
      // A deleted task's completion still happened: leave it counted.
    }
    for (const e of last.values()) {
      if (e.to !== "done") continue;
      const i = starts.indexOf(weekStart(e.t));
      if (i === -1) continue;
      if (e.source === "claude") out[i].claude++;
      else out[i].user++;
    }
  }
  return out;
}

/** The y-axis top for the chart: a multiple of 4 (so 4 gridlines land on whole numbers), at least 4. */
export function chartMax(counts: WeekCount[]): number {
  const max = Math.max(0, ...counts.flatMap((c) => [c.claude, c.user]));
  return Math.max(4, Math.ceil(max / 4) * 4);
}

// ── Task history (drawer) ──────────────────────────────────────────────────

export interface HistoryItem {
  t: number;
  source: Source;
  /** "ticked", "set status to", "created this task"… (after "You" / "Claude"). */
  text: string;
  /** Shown in the foreground colour after `text`. */
  detail?: string;
}

export const FIELD_LABEL: Record<TaskField, string> = {
  title: "the title",
  priority: "the priority",
  due: "the due date",
  tags: "the tags",
  milestone: "the milestone",
  description: "the description",
  subtasks: "the subtasks",
};

export const joinWords = (words: string[]) => (words.length <= 1 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);

function historyItem(e: LogEvent): HistoryItem | null {
  const base = { t: e.t, source: e.source };
  switch (e.type) {
    case "task_added":
      return { ...base, text: "created this task" };
    case "task_status":
      return { ...base, text: "set status to", detail: TASK_STATUS_WORD[e.to ?? ""] ?? e.to };
    case "subtask_done":
      return { ...base, text: "ticked", detail: e.subtask };
    case "task_edited": {
      const fields = (e.fields ?? []).filter((f) => f in FIELD_LABEL);
      return fields.length ? { ...base, text: `changed ${joinWords(fields.map((f) => FIELD_LABEL[f]))}` } : null;
    }
    default:
      return null;
  }
}

/**
 * A task's history, newest first. Events are matched by `{#id}`; events logged before the task had
 * one (no `taskId`) are matched by title. The same change made again and again in a row (the
 * description saving while you type) shows once.
 */
export function taskHistory(events: LogEvent[], task: { id?: string; title: string }): HistoryItem[] {
  const title = task.title.trim();
  const mine = events.filter((e) => (e.taskId ? e.taskId === task.id : (e.title ?? "").trim() === title));
  const out: HistoryItem[] = [];
  for (const e of mine) {
    const item = historyItem(e);
    if (!item) continue;
    const prev = out[out.length - 1];
    if (prev && prev.source === item.source && prev.text === item.text && prev.detail === item.detail && item.text.startsWith("changed")) {
      out[out.length - 1] = item;
    } else out.push(item);
  }
  return out.reverse();
}
