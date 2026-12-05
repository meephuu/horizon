// Immutable edits on a parsed roadmap. Each returns a new Roadmap and leaves the input alone,
// so the result can go straight into React state. Only the touched nodes change, which means
// only their lines are rewritten when the file is saved.
import type { Milestone, MilestoneItem, MilestoneStatus, Priority, RawLine, Roadmap, Subtask, Task, TaskStatus } from "./types";

type TaskPatch = Partial<{
  title: string;
  status: TaskStatus;
  priority: Priority | undefined;
  due: string | undefined;
  tags: string[];
}>;

type MilestonePatch = Partial<{
  title: string;
  status: MilestoneStatus | undefined;
  start: string | undefined;
  due: string | undefined;
}>;

const blank = (): RawLine => ({ kind: "raw", text: "" });
const isBlank = (i: MilestoneItem) => i.kind === "raw" && i.text.trim() === "";

// ── Lookups ────────────────────────────────────────────────────────────────

export function allTasks(r: Roadmap): Task[] {
  return r.milestones.flatMap((m) => m.items.filter((i): i is Task => i.kind === "task"));
}

export function findTask(r: Roadmap, id: string): { milestone: Milestone; task: Task } | undefined {
  for (const milestone of r.milestones) {
    for (const item of milestone.items) {
      if (item.kind === "task" && item.id === id) return { milestone, task: item };
    }
  }
  return undefined;
}

export const subtasks = (t: Task): Subtask[] => t.body.filter((b): b is Subtask => b.kind === "subtask");

export function taskDescription(t: Task): string {
  const lines = t.body.flatMap((b) => (b.kind === "desc" ? [b.text] : []));
  while (lines.length && lines[lines.length - 1] === "") lines.pop();
  return lines.join("\n");
}

/** Next free ID: `m3`, `t12`… */
export function nextId(r: Roadmap, prefix: "m" | "t"): string {
  const ids = prefix === "m" ? r.milestones.map((m) => m.id) : allTasks(r).map((t) => t.id);
  let max = 0;
  for (const id of ids) {
    const m = id && new RegExp(`^${prefix}(\\d+)$`).exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}${max + 1}`;
}

// ── Internal helpers ───────────────────────────────────────────────────────

function mapTask(r: Roadmap, id: string, fn: (t: Task) => Task): Roadmap {
  let found = false;
  const milestones = r.milestones.map((m) => {
    if (!m.items.some((i) => i.kind === "task" && i.id === id)) return m;
    found = true;
    return { ...m, items: m.items.map((i) => (i.kind === "task" && i.id === id ? fn(i) : i)) };
  });
  if (!found) throw new Error(`No task #${id}`);
  return { ...r, milestones };
}

function mapMilestone(r: Roadmap, id: string, fn: (m: Milestone) => Milestone): Roadmap {
  if (!r.milestones.some((m) => m.id === id)) throw new Error(`No milestone #${id}`);
  return { ...r, milestones: r.milestones.map((m) => (m.id === id ? fn(m) : m)) };
}

/** Inserts a task at `index` among the milestone's tasks (default: last), keeping blank lines tidy. */
function insertTask(m: Milestone, task: Task, index: number | undefined, isLast: boolean): Milestone {
  const items = [...m.items];
  const taskPositions = items.flatMap((it, i) => (it.kind === "task" ? [i] : []));
  if (taskPositions.length) {
    const at =
      index === undefined || index >= taskPositions.length
        ? taskPositions[taskPositions.length - 1] + 1
        : taskPositions[Math.max(0, index)];
    items.splice(at, 0, task);
    return { ...m, items };
  }
  // First task in this milestone: one blank line after the heading, and one before the next heading.
  let at = 0;
  while (at < items.length && isBlank(items[at])) at++;
  const add: MilestoneItem[] = at === 0 ? [blank(), task] : [task];
  if (at === items.length && !isLast) add.push(blank());
  items.splice(at, 0, ...add);
  return { ...m, items };
}

function taskShape(r: Roadmap, m: Milestone): Pick<Task, "indent" | "bullet" | "childIndent"> {
  const sibling = m.items.find((i): i is Task => i.kind === "task") ?? allTasks(r)[0];
  return sibling
    ? { indent: sibling.indent, bullet: sibling.bullet, childIndent: sibling.childIndent }
    : { indent: "", bullet: "-", childIndent: "  " };
}

// ── Tasks ──────────────────────────────────────────────────────────────────

export function updateTask(r: Roadmap, id: string, patch: TaskPatch): Roadmap {
  return mapTask(r, id, (t) => ({ ...t, ...patch }));
}

export function addTask(
  r: Roadmap,
  milestoneId: string,
  fields: { title: string } & TaskPatch,
  index?: number,
): { roadmap: Roadmap; id: string } {
  const id = nextId(r, "t");
  const last = r.milestones[r.milestones.length - 1]?.id === milestoneId;
  const roadmap = mapMilestone(r, milestoneId, (m) => {
    const task: Task = { kind: "task", id, status: "todo", tags: [], extra: [], body: [], ...taskShape(r, m), ...fields };
    return insertTask(m, task, index, last);
  });
  return { roadmap, id };
}

export function removeTask(r: Roadmap, id: string): Roadmap {
  if (!findTask(r, id)) throw new Error(`No task #${id}`);
  return {
    ...r,
    milestones: r.milestones.map((m) =>
      m.items.some((i) => i.kind === "task" && i.id === id)
        ? { ...m, items: m.items.filter((i) => !(i.kind === "task" && i.id === id)) }
        : m,
    ),
  };
}

/** Moves a task to `index` among the tasks of `milestoneId` (for drag and drop). */
export function moveTask(r: Roadmap, id: string, milestoneId: string, index: number): Roadmap {
  const found = findTask(r, id);
  if (!found) throw new Error(`No task #${id}`);
  const without = removeTask(r, id);
  const last = without.milestones[without.milestones.length - 1]?.id === milestoneId;
  return mapMilestone(without, milestoneId, (m) => insertTask(m, found.task, index, last));
}

/** Where a dragged task lands: right before or after another task, or (neither) at the end of the milestone. */
export interface TaskPlace {
  milestoneId: string;
  before?: string;
  after?: string;
}

/**
 * Moves a task next to another one, for drag and drop. Placing it where it already is changes
 * nothing (not even the blank or unknown lines around it).
 */
export function placeTask(r: Roadmap, id: string, place: TaskPlace): Roadmap {
  const found = findTask(r, id);
  if (!found) throw new Error(`No task #${id}`);
  if (place.before === id || place.after === id) return r;
  const target = r.milestones.find((m) => m.id === place.milestoneId);
  if (!target) throw new Error(`No milestone #${place.milestoneId}`);

  const without = removeTask(r, id);
  const ids = without.milestones
    .find((m) => m.id === place.milestoneId)!
    .items.flatMap((i) => (i.kind === "task" ? [i.id] : []));
  const anchor = place.before ?? place.after;
  let index = ids.length;
  if (anchor !== undefined) {
    const at = ids.indexOf(anchor);
    if (at === -1) throw new Error(`No task #${anchor} in that milestone`);
    index = place.before !== undefined ? at : at + 1;
  }

  // Same milestone, same spot: leave the file alone.
  if (found.milestone.id === place.milestoneId) {
    const current = found.milestone.items.filter((i) => i.kind === "task").indexOf(found.task);
    if (current === index) return r;
  }
  return moveTask(r, id, place.milestoneId, index);
}

export function setTaskDescription(r: Roadmap, id: string, text: string): Roadmap {
  return mapTask(r, id, (t) => {
    const firstDesc = t.body.findIndex((b) => b.kind === "desc");
    const rest = t.body.filter((b) => b.kind !== "desc");
    const lines = text === "" ? [] : text.split(/\r?\n/).map((line) => ({ kind: "desc" as const, text: line }));
    const at = firstDesc === -1 ? 0 : t.body.slice(0, firstDesc).filter((b) => b.kind !== "desc").length;
    return { ...t, body: [...rest.slice(0, at), ...lines, ...rest.slice(at)] };
  });
}

// ── Subtasks (addressed by their position among the task's subtasks) ───────

export function addSubtask(r: Roadmap, taskId: string, title: string): Roadmap {
  return mapTask(r, taskId, (t) => {
    const subs = subtasks(t);
    const ref = subs[subs.length - 1];
    const sub: Subtask = { kind: "subtask", title, done: false, indent: ref?.indent ?? t.childIndent, bullet: ref?.bullet ?? t.bullet };
    let at = ref ? t.body.indexOf(ref) + 1 : t.body.length;
    // The first subtask goes after the description, not after its trailing blank lines.
    if (!ref) {
      while (at > 0) {
        const prev = t.body[at - 1];
        if (prev.kind !== "desc" || prev.text !== "") break;
        at--;
      }
    }
    return { ...t, body: [...t.body.slice(0, at), sub, ...t.body.slice(at)] };
  });
}

export function updateSubtask(r: Roadmap, taskId: string, index: number, patch: Partial<{ title: string; done: boolean }>): Roadmap {
  return mapTask(r, taskId, (t) => {
    const target = subtasks(t)[index];
    if (!target) throw new Error(`Task #${taskId} has no subtask ${index}`);
    return { ...t, body: t.body.map((b) => (b === target ? { ...target, ...patch } : b)) };
  });
}

export function removeSubtask(r: Roadmap, taskId: string, index: number): Roadmap {
  return mapTask(r, taskId, (t) => {
    const target = subtasks(t)[index];
    if (!target) throw new Error(`Task #${taskId} has no subtask ${index}`);
    return { ...t, body: t.body.filter((b) => b !== target) };
  });
}

/** Moves subtask `from` to position `to` among the task's subtasks. Description lines stay put. */
export function moveSubtask(r: Roadmap, taskId: string, from: number, to: number): Roadmap {
  if (from === to) return r;
  return mapTask(r, taskId, (t) => {
    const subs = subtasks(t);
    const moving = subs[from];
    const anchor = subs[to];
    if (!moving || !anchor) throw new Error(`Task #${taskId} has no subtask ${moving ? to : from}`);
    const body = t.body.filter((b) => b !== moving);
    const at = body.indexOf(anchor) + (from < to ? 1 : 0);
    return { ...t, body: [...body.slice(0, at), moving, ...body.slice(at)] };
  });
}

// ── Milestones ─────────────────────────────────────────────────────────────

export function updateMilestone(r: Roadmap, id: string, patch: MilestonePatch): Roadmap {
  return mapMilestone(r, id, (m) => ({ ...m, ...patch }));
}

/** Marks a milestone active. If it has no start date yet, `today` becomes its start. */
export function activateMilestone(r: Roadmap, id: string, today: string): Roadmap {
  return mapMilestone(r, id, (m) => ({ ...m, status: "active", start: m.start ?? today }));
}

export function addMilestone(
  r: Roadmap,
  fields: { title: string } & MilestonePatch,
): { roadmap: Roadmap; id: string } {
  const id = nextId(r, "m");
  const milestones = [...r.milestones];
  const prev = milestones[milestones.length - 1];
  if (prev) {
    const lastItem = prev.items[prev.items.length - 1];
    if (!lastItem || !isBlank(lastItem)) milestones[milestones.length - 1] = { ...prev, items: [...prev.items, blank()] };
  } else if (r.preamble.length && r.preamble[r.preamble.length - 1].text.trim() !== "") {
    r = { ...r, preamble: [...r.preamble, blank()] };
  }
  milestones.push({ kind: "milestone", id, extra: [], items: [], ...fields });
  return { roadmap: { ...r, milestones, finalNewline: true }, id };
}

/** Removes a milestone with everything under it (the UI only offers this for milestones without tasks). */
export function removeMilestone(r: Roadmap, id: string): Roadmap {
  const index = r.milestones.findIndex((m) => m.id === id);
  if (index === -1) throw new Error(`No milestone #${id}`);
  const milestones = r.milestones.filter((m) => m.id !== id);
  // Removing the last one: the blank lines that separated it from the one before go too.
  const prev = milestones[index - 1];
  if (index === r.milestones.length - 1 && prev) {
    const items = [...prev.items];
    while (items.length && isBlank(items[items.length - 1])) items.pop();
    milestones[index - 1] = { ...prev, items };
  }
  return { ...r, milestones };
}

/** Gives every milestone and task without an ID the next free one (`#m<n>`, `#t<n>`), in file order. */
export function assignIds(r: Roadmap): Roadmap {
  let nextM = Number(nextId(r, "m").slice(1));
  let nextT = Number(nextId(r, "t").slice(1));
  let changed = false;
  const milestones = r.milestones.map((m) => {
    let mm = m;
    if (!m.id) {
      mm = { ...m, id: `m${nextM++}` };
      changed = true;
    }
    if (!mm.items.some((i) => i.kind === "task" && !i.id)) return mm;
    changed = true;
    return { ...mm, items: mm.items.map((i) => (i.kind === "task" && !i.id ? { ...i, id: `t${nextT++}` } : i)) };
  });
  return changed ? { ...r, milestones } : r;
}
