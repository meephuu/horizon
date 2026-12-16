// What changed between two versions of roadmap.md, as `log.jsonl` events (docs/SPEC.md → 3.1, 4.4),
// and whether a Claude session is live in a project (from the hook events in the same log).
import { isReadOnly, milestoneStatus, taskPriority, type Milestone, type Roadmap, type Task } from "@/lib/roadmap";

export type Source = "user" | "claude";
export type TaskField = "title" | "priority" | "due" | "tags" | "milestone" | "description" | "subtasks";

/** One change, without the `ts` / `source` every log line gets. `title` is there so the log reads on its own. */
export type RoadmapChange =
  | { type: "task_added"; taskId?: string; title: string; milestone: string }
  | { type: "task_deleted"; taskId?: string; title: string }
  | { type: "task_status"; taskId?: string; title: string; from: Task["status"]; to: Task["status"] }
  | { type: "task_edited"; taskId?: string; title: string; fields: TaskField[] }
  | { type: "subtask_done"; taskId?: string; title: string; subtask: string }
  | { type: "milestone_changed"; milestoneId?: string; title: string; change: "added" | "removed" | "status" | "renamed" | "due"; from?: string; to?: string };

interface Placed {
  task: Task;
  milestone: Milestone;
}

const tasksOf = (r: Roadmap): Placed[] =>
  r.milestones.flatMap((milestone) => milestone.items.flatMap((task) => (task.kind === "task" ? [{ task, milestone }] : [])));

const subtasksOf = (t: Task) => t.body.flatMap((b) => (b.kind === "subtask" ? [b] : []));
const descriptionOf = (t: Task) => t.body.flatMap((b) => (b.kind === "desc" ? [b.text] : [])).join("\n");
const milestoneKey = (m: Milestone) => m.id ?? `title:${m.title}`;
/** The same milestone: same ID, or the same title while one side has no ID yet (Horizon just gave it one). */
const sameMilestone = (b: Milestone, a: Milestone) =>
  milestoneKey(b) === milestoneKey(a) || ((!b.id || !a.id) && b.title.trim() === a.title.trim());
const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Pairs each task in `before` with the same task in `after`: by `{#id}` first, then (for tasks with no
 * ID yet, e.g. just added by Claude) by title. Horizon gives such tasks an ID on its next save, and
 * that must not look like a delete plus an add.
 */
function pairTasks(before: Placed[], after: Placed[]): { pairs: [Placed, Placed][]; removed: Placed[]; added: Placed[] } {
  const pairs: [Placed, Placed][] = [];
  const left = new Set(after);
  const byId = new Map(after.filter((p) => p.task.id).map((p) => [p.task.id!, p]));
  const unpaired: Placed[] = [];
  for (const b of before) {
    const a = b.task.id ? byId.get(b.task.id) : undefined;
    if (a && left.has(a)) {
      pairs.push([b, a]);
      left.delete(a);
    } else unpaired.push(b);
  }
  const removed: Placed[] = [];
  for (const b of unpaired) {
    // Only an ID appearing (none → some) or disappearing is allowed when pairing by title.
    const a = [...left].find((p) => p.task.title.trim() === b.task.title.trim() && (!b.task.id || !p.task.id));
    if (a) {
      pairs.push([b, a]);
      left.delete(a);
    } else removed.push(b);
  }
  return { pairs, removed, added: [...left] };
}

function taskChanges([b, a]: [Placed, Placed]): RoadmapChange[] {
  const out: RoadmapChange[] = [];
  const ref = { taskId: a.task.id ?? b.task.id, title: a.task.title };
  if (b.task.status !== a.task.status) out.push({ type: "task_status", ...ref, from: b.task.status, to: a.task.status });

  const fields: TaskField[] = [];
  if (b.task.title !== a.task.title) fields.push("title");
  if (taskPriority(b.task) !== taskPriority(a.task)) fields.push("priority");
  if ((b.task.due ?? "") !== (a.task.due ?? "")) fields.push("due");
  if (!sameList(b.task.tags, a.task.tags)) fields.push("tags");
  if (!sameMilestone(b.milestone, a.milestone)) fields.push("milestone");
  if (descriptionOf(b.task) !== descriptionOf(a.task)) fields.push("description");

  // Ticking a subtask gets its own event; any other subtask change (added, renamed, unticked…) is an edit.
  const subsBefore = subtasksOf(b.task);
  const subsAfter = subtasksOf(a.task);
  const ticked = subsAfter.filter((s) => s.done && subsBefore.some((p) => p.title === s.title && !p.done));
  for (const s of ticked) out.push({ type: "subtask_done", ...ref, subtask: s.title });
  const key = (s: { title: string; done: boolean }, tick: boolean) => `${s.done || tick ? 1 : 0}${s.title}`;
  const tickedTitles = new Set(ticked.map((s) => s.title));
  if (!sameList(subsBefore.map((s) => key(s, tickedTitles.has(s.title))), subsAfter.map((s) => key(s, false)))) fields.push("subtasks");

  if (fields.length > 0) out.push({ type: "task_edited", ...ref, fields });
  return out;
}

function milestoneChanges(before: Roadmap, after: Roadmap): RoadmapChange[] {
  const out: RoadmapChange[] = [];
  const old = new Map(before.milestones.map((m) => [milestoneKey(m), m]));
  const seen = new Set<string>();
  for (const m of after.milestones) {
    const ref = { milestoneId: m.id, title: m.title };
    const b = old.get(milestoneKey(m)) ?? before.milestones.find((x) => !x.id && !m.id && x.title === m.title);
    if (!b) {
      // A milestone that just got its ID isn't new.
      const unnamed = before.milestones.find((x) => !x.id && x.title === m.title);
      if (unnamed) seen.add(milestoneKey(unnamed));
      else out.push({ type: "milestone_changed", ...ref, change: "added" });
      continue;
    }
    seen.add(milestoneKey(b));
    if (b.title !== m.title) out.push({ type: "milestone_changed", ...ref, change: "renamed", from: b.title, to: m.title });
    if (milestoneStatus(b) !== milestoneStatus(m)) out.push({ type: "milestone_changed", ...ref, change: "status", from: milestoneStatus(b), to: milestoneStatus(m) });
    if ((b.due ?? "") !== (m.due ?? "")) out.push({ type: "milestone_changed", ...ref, change: "due", from: b.due, to: m.due });
  }
  for (const m of before.milestones) {
    if (!seen.has(milestoneKey(m))) out.push({ type: "milestone_changed", milestoneId: m.id, title: m.title, change: "removed" });
  }
  return out;
}

/**
 * Everything that changed from `before` to `after`. Empty when either is missing or has errors (a file
 * Claude is halfway through writing would otherwise look like lots of deleted tasks).
 */
export function roadmapChanges(before: Roadmap | null, after: Roadmap | null): RoadmapChange[] {
  if (!before || !after || isReadOnly(before) || isReadOnly(after)) return [];
  const { pairs, removed, added } = pairTasks(tasksOf(before), tasksOf(after));
  return [
    ...milestoneChanges(before, after),
    ...added.map((p): RoadmapChange => ({ type: "task_added", taskId: p.task.id, title: p.task.title, milestone: p.milestone.title })),
    ...pairs.flatMap(taskChanges),
    ...removed.map((p): RoadmapChange => ({ type: "task_deleted", taskId: p.task.id, title: p.task.title })),
  ];
}

/** How the UI finds a changed task again: its ID, or its title while it has none. */
export const taskKey = (t: { id?: string; title: string }) => t.id ?? `title:${t.title.trim()}`;

/** The tasks these changes touched (deleted ones excluded), as `taskKey`s. */
export function changedTaskKeys(changes: RoadmapChange[]): Set<string> {
  return new Set(
    changes.flatMap((c) => (c.type === "task_deleted" || c.type === "milestone_changed" ? [] : [taskKey({ id: c.taskId, title: c.title })])),
  );
}

/** The changes as `log.jsonl` lines (no newlines). Keys without a value are left out. */
export function logLines(changes: RoadmapChange[], source: Source, now: Date, sessionId?: string): string[] {
  const ts = now.toISOString();
  return changes.map((c) => JSON.stringify({ ts, source, ...c, ...(sessionId ? { sessionId } : {}) }));
}

// ── Claude sessions ────────────────────────────────────────────────────────

/** A session that started this long ago without an end (Claude crashed, the PC slept…) no longer counts. */
export const SESSION_STALE_MS = 12 * 60 * 60 * 1000;

/**
 * The Claude session that's live in a project right now, from the end of its log: the most recently
 * active session that started and hasn't ended. Null when there's none.
 */
export function liveSession(logText: string, now: Date): string | null {
  const sessions = new Map<string, { ended: boolean; last: number }>();
  for (const line of logText.split("\n")) {
    if (!line.trim()) continue;
    let e: { ts?: unknown; source?: unknown; type?: unknown; sessionId?: unknown };
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    if (e.source !== "claude" || typeof e.sessionId !== "string" || typeof e.ts !== "string") continue;
    const t = Date.parse(e.ts);
    if (Number.isNaN(t)) continue;
    const s = sessions.get(e.sessionId) ?? { ended: false, last: 0 };
    if (e.type === "session_start") s.ended = false;
    if (e.type === "session_end") s.ended = true;
    s.last = Math.max(s.last, t);
    sessions.set(e.sessionId, s);
  }
  let best: { id: string; last: number } | null = null;
  for (const [id, s] of sessions) {
    if (s.ended || now.getTime() - s.last > SESSION_STALE_MS) continue;
    if (!best || s.last > best.last) best = { id, last: s.last };
  }
  return best?.id ?? null;
}
