// What the Roadmap List shows: filters, grouping per milestone, and references to tasks that may
// not have an {#id} yet. Pure functions: `today` is passed in.
import { addDays } from "@/lib/dates";
import { assignIds, findTask, subtasks, taskDescription } from "./edit";
import { taskPriority, type Milestone, type Priority, type Roadmap, type Task, type TaskStatus } from "./types";

// ── Filters ────────────────────────────────────────────────────────────────

export type DueFilter = "any" | "overdue" | "week" | "has-due";

export interface TaskFilters {
  search: string;
  /** Done tasks fold away under "N done" in each milestone. On by default. */
  hideDone: boolean;
  /** Cancelled tasks are hidden unless this is on. */
  showCancelled: boolean;
  /** Empty means any priority. */
  priorities: Priority[];
  /** Empty means any tag; otherwise a task needs at least one of them. */
  tags: string[];
  due: DueFilter;
}

export const DEFAULT_FILTERS: TaskFilters = {
  search: "",
  hideDone: true,
  showCancelled: false,
  priorities: [],
  tags: [],
  due: "any",
};

/** True when a filter narrows the list (the default Hide done doesn't count). */
export const filtersActive = (f: TaskFilters): boolean =>
  f.search.trim() !== "" || f.priorities.length > 0 || f.tags.length > 0 || f.due !== "any";

const isOpen = (t: Task) => t.status === "todo" || t.status === "in_progress";

function matchesSearch(t: Task, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    t.title,
    t.id ? `#${t.id}` : "",
    ...t.tags,
    taskDescription(t),
    ...subtasks(t).map((s) => s.title),
  ];
  return haystack.some((h) => h.toLowerCase().includes(q));
}

function matchesDue(t: Task, due: DueFilter, today: string): boolean {
  switch (due) {
    case "any":
      return true;
    case "has-due":
      return t.due !== undefined;
    case "overdue":
      return t.due !== undefined && t.due < today && isOpen(t);
    case "week":
      return t.due !== undefined && t.due >= today && t.due <= addDays(today, 6);
  }
}

/** Search, priority, tag and due filters (not the done / cancelled visibility). */
export function matchesFilters(t: Task, f: TaskFilters, today: string): boolean {
  if (f.priorities.length && !f.priorities.includes(taskPriority(t))) return false;
  if (f.tags.length && !t.tags.some((tag) => f.tags.includes(tag))) return false;
  return matchesDue(t, f.due, today) && matchesSearch(t, f.search);
}

/** Every tag used in the roadmap, sorted. */
export function allTags(r: Roadmap): string[] {
  const tags = new Set<string>();
  for (const m of r.milestones) for (const i of m.items) if (i.kind === "task") i.tags.forEach((t) => tags.add(t));
  return [...tags].sort((a, b) => a.localeCompare(b));
}

// ── References ─────────────────────────────────────────────────────────────

/**
 * Points at a task. Tasks added by hand or by Claude may have no {#id} until the next save, so a
 * reference also keeps the task's position: the milestone's index and the item's index in it.
 */
export interface TaskRef {
  id?: string;
  milestone: number;
  item: number;
}

export interface TaskEntry {
  task: Task;
  ref: TaskRef;
}

export function resolveTask(r: Roadmap, ref: TaskRef): { task: Task; milestone: Milestone; milestoneIndex: number } | undefined {
  if (ref.id) {
    const found = findTask(r, ref.id);
    return found && { ...found, milestoneIndex: r.milestones.indexOf(found.milestone) };
  }
  const milestone = r.milestones[ref.milestone];
  const item = milestone?.items[ref.item];
  return item?.kind === "task" ? { task: item, milestone, milestoneIndex: ref.milestone } : undefined;
}

/** Where a task named in the activity log is now: by `{#id}`, else (for events logged before it had one) by title. */
export function findTaskRef(r: Roadmap | null, task: { id?: string; title: string }): TaskRef | undefined {
  if (!r) return undefined;
  const title = task.title.trim();
  for (const [m, milestone] of r.milestones.entries()) {
    for (const [i, item] of milestone.items.entries()) {
      if (item.kind !== "task") continue;
      if (task.id ? item.id === task.id : item.title.trim() === title) return { id: item.id, milestone: m, item: i };
    }
  }
  return undefined;
}

/**
 * Runs an edit helper that needs a task ID. A task without one gets it first (assignIds keeps
 * every position, so the reference still points at the same task).
 */
export function withTaskId(r: Roadmap, ref: TaskRef, op: (r: Roadmap, id: string) => Roadmap): Roadmap {
  if (ref.id) return op(r, ref.id);
  const withIds = assignIds(r);
  const item = withIds.milestones[ref.milestone]?.items[ref.item];
  if (item?.kind !== "task" || !item.id) throw new Error("That task isn't in the roadmap any more.");
  return op(withIds, item.id);
}

/**
 * The same for several references at once (for drag and drop: the dragged task and the one it
 * lands next to). Missing references stay undefined.
 */
export function withTaskIds(
  r: Roadmap,
  refs: (TaskRef | undefined)[],
  op: (r: Roadmap, ids: (string | undefined)[]) => Roadmap,
): Roadmap {
  const withIds = refs.some((ref) => ref && !ref.id) ? assignIds(r) : r;
  const ids = refs.map((ref) => {
    if (!ref) return undefined;
    if (ref.id) return ref.id;
    const item = withIds.milestones[ref.milestone]?.items[ref.item];
    if (item?.kind !== "task" || !item.id) throw new Error("That task isn't in the roadmap any more.");
    return item.id;
  });
  return op(withIds, ids);
}

/** The same for a milestone, by its index. */
export function withMilestoneId(r: Roadmap, index: number, op: (r: Roadmap, id: string) => Roadmap): Roadmap {
  const withIds = r.milestones[index]?.id ? r : assignIds(r);
  const id = withIds.milestones[index]?.id;
  if (!id) throw new Error("That milestone isn't in the roadmap any more.");
  return op(withIds, id);
}

// ── Grouping ───────────────────────────────────────────────────────────────

export interface MilestoneView {
  /** Tasks shown as rows, in file order. */
  shown: TaskEntry[];
  /** Done tasks folded under "N done" when Hide done is on. */
  folded: TaskEntry[];
  /** Tasks in the milestone before filtering (cancelled left out). */
  total: number;
}

/** The milestone's tasks in file order, each with its reference. */
export function taskEntries(r: Roadmap, index: number): TaskEntry[] {
  return r.milestones[index].items.flatMap((item, i) =>
    item.kind === "task" ? [{ task: item, ref: { id: item.id, milestone: index, item: i } }] : [],
  );
}

/** Tasks that pass the filters (Hide done is left to the caller). */
const visibleEntries = (entries: TaskEntry[], f: TaskFilters, today: string) =>
  entries.filter(({ task }) => (f.showCancelled || task.status !== "cancelled") && matchesFilters(task, f, today));

export function milestoneView(r: Roadmap, index: number, f: TaskFilters, today: string): MilestoneView {
  const entries = taskEntries(r, index);
  const visible = visibleEntries(entries, f, today);
  const total = entries.filter((e) => e.task.status !== "cancelled").length;
  if (!f.hideDone) return { shown: visible, folded: [], total };
  return {
    shown: visible.filter((e) => e.task.status !== "done"),
    folded: visible.filter((e) => e.task.status === "done"),
    total,
  };
}

// ── Board ──────────────────────────────────────────────────────────────────

export type BoardColumn = "todo" | "in_progress" | "done";
export const BOARD_COLUMNS: BoardColumn[] = ["todo", "in_progress", "done"];

/** Cancelled tasks sit in the Done column (and only show with Show cancelled). */
export const columnOf = (s: TaskStatus): BoardColumn => (s === "cancelled" ? "done" : s);

/** One milestone's tasks per Board column, in file order, filtered like the List. */
export function boardView(r: Roadmap, index: number, f: TaskFilters, today: string): Record<BoardColumn, TaskEntry[]> {
  const columns: Record<BoardColumn, TaskEntry[]> = { todo: [], in_progress: [], done: [] };
  for (const e of visibleEntries(taskEntries(r, index), f, today)) columns[columnOf(e.task.status)].push(e);
  return columns;
}

/** Which milestones start unfolded: the active ones, or the first if none is active. */
export function defaultOpenMilestones(r: Roadmap): Set<number> {
  const open = new Set<number>();
  r.milestones.forEach((m, i) => m.status === "active" && open.add(i));
  if (open.size === 0 && r.milestones.length) open.add(0);
  return open;
}

// ── Input cleanup ──────────────────────────────────────────────────────────

/** A task or milestone title on one line. Empty means "keep the old one". */
export const cleanTitle = (s: string): string => s.replace(/\s+/g, " ").trim();

/** Tags are written as `tags:a,b`, so no spaces, commas or braces. */
export const cleanTag = (s: string): string =>
  s.trim().replace(/[\s,]+/g, "-").replace(/[{}]/g, "").replace(/^-+|-+$/g, "");
