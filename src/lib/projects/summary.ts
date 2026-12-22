// What the Dashboard and sidebar show, computed from parsed roadmaps. Pure functions: `today` is passed in.
import { allTasks, milestoneStatus, taskPriority, type Milestone, type Roadmap, type Task } from "@/lib/roadmap";
import { addDays, daysBetween, toISODate } from "@/lib/dates";
import type { Project } from "./model";

const isOpen = (t: Task) => t.status === "todo" || t.status === "in_progress";
const tasksOf = (m: Milestone) => m.items.filter((i): i is Task => i.kind === "task");

/** Todo + in progress, across the whole roadmap. */
export function openTaskCount(r: Roadmap | null): number {
  return r ? allTasks(r).filter(isOpen).length : 0;
}

/** The active milestone due soonest; one with no due date comes last. */
export function focusMilestone(r: Roadmap | null): Milestone | null {
  if (!r) return null;
  const active = r.milestones.filter((m) => milestoneStatus(m) === "active");
  // A stable sort keeps file order between milestones with the same (or no) due date.
  return [...active].sort((a, b) => (a.due ?? "9999-12-31").localeCompare(b.due ?? "9999-12-31"))[0] ?? null;
}

/** Done tasks out of all tasks, leaving cancelled ones out. */
export function milestoneProgress(m: Milestone): { done: number; total: number; percent: number } {
  const tasks = tasksOf(m).filter((t) => t.status !== "cancelled");
  const done = tasks.filter((t) => t.status === "done").length;
  return { done, total: tasks.length, percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0 };
}

/**
 * Where the milestone's horizon line starts: its `start:`, else the previous milestone's `due:`,
 * else the day the project was added.
 */
export function milestoneStart(r: Roadmap, m: Milestone, createdAt: string): string {
  if (m.start) return m.start;
  const i = r.milestones.indexOf(m);
  for (let j = i - 1; j >= 0; j--) {
    const due = r.milestones[j].due;
    if (due) return due;
  }
  const created = new Date(createdAt);
  return Number.isNaN(created.getTime()) || created.getTime() === 0 ? (m.due ?? toISODate(new Date())) : toISODate(created);
}

export interface Timeline {
  start: string;
  due: string;
  /** Today's position from start to due, 0–1. */
  elapsed: number;
  daysLeft: number;
  /** Days from start at each full week. */
  weekTicks: number[];
  spanDays: number;
  /** Tasks done minus the tasks expected by now if work went at an even pace. */
  aheadBy: number;
}

export function milestoneTimeline(r: Roadmap, m: Milestone, createdAt: string, today: string): Timeline | null {
  if (!m.due) return null;
  const start = milestoneStart(r, m, createdAt);
  const spanDays = daysBetween(start, m.due);
  if (spanDays <= 0) return null;
  const elapsed = Math.min(1, Math.max(0, daysBetween(start, today) / spanDays));
  const { done, total } = milestoneProgress(m);
  const weekTicks: number[] = [];
  for (let d = 7; d < spanDays; d += 7) weekTicks.push(d);
  return { start, due: m.due, elapsed, daysLeft: daysBetween(today, m.due), weekTicks, spanDays, aheadBy: done - total * elapsed };
}

export function paceText(aheadBy: number): string {
  const n = Math.round(Math.abs(aheadBy));
  if (n === 0) return "On pace";
  return `About ${n} task${n === 1 ? "" : "s"} ${aheadBy < 0 ? "behind" : "ahead of"} pace`;
}

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const;

/** The "next up" order: in progress first, then by priority, then by due date (none last); file order on ties. */
export function compareNext(a: Task, b: Task): number {
  return (
    Number(b.status === "in_progress") - Number(a.status === "in_progress") ||
    PRIORITY_RANK[taskPriority(a)] - PRIORITY_RANK[taskPriority(b)] ||
    (a.due ?? "9999-12-31").localeCompare(b.due ?? "9999-12-31")
  );
}

/** Open tasks in the "next up" order (Array.sort is stable, so file order breaks ties). */
export function nextTasks(m: Milestone, count: number): Task[] {
  return tasksOf(m).filter(isOpen).sort(compareNext).slice(0, count);
}

/**
 * When a project last saw work (ms), or null: the latest of roadmap.md's save, its log's newest change (you or
 * Claude) and its newest commit. Opening or closing a Claude session isn't work (decided 2026-12-23). Logs are
 * oldest first; commits newest first.
 */
export function lastActiveAt(
  project: Project,
  events?: readonly { t: number; type: string }[],
  commits?: readonly { time: number }[],
): number | null {
  let i = (events?.length ?? 0) - 1;
  while (i >= 0 && (events![i].type === "session_start" || events![i].type === "session_end")) i--;
  const times = [project.roadmapModified ?? 0, i >= 0 ? events![i].t : 0, commits?.[0]?.time ?? 0];
  const latest = Math.max(...times);
  return latest > 0 ? latest : null;
}

/**
 * The project to put in the focus card: the active project with work most recently (`activeAt`, by default
 * roadmap.md's save time), whether or not it has an active milestone (decided 2026-12-23).
 * Projects with a problem (e.g. a roadmap.md with errors) are left out.
 */
export function focusProject(projects: Project[], activeAt: (p: Project) => number | null = (p) => p.roadmapModified): Project | null {
  const active = projects
    .filter((p) => p.meta.status === "active" && p.roadmap && !p.problem)
    .sort((a, b) => (activeAt(b) ?? 0) - (activeAt(a) ?? 0));
  return active[0] ?? null;
}

export interface DueItem {
  kind: "task" | "milestone";
  title: string;
  due: string;
  project: Project;
  /** Days from today (negative = overdue). */
  inDays: number;
}

/** Open tasks and unfinished milestones due within `days` (overdue ones included), soonest first. */
export function dueSoon(projects: Project[], today: string, days = 7): DueItem[] {
  const until = addDays(today, days);
  const items: DueItem[] = [];
  for (const project of projects) {
    if (!project.roadmap || project.meta.status !== "active") continue;
    for (const m of project.roadmap.milestones) {
      if (m.due && m.due <= until && milestoneStatus(m) !== "done") {
        items.push({ kind: "milestone", title: m.title, due: m.due, project, inDays: daysBetween(today, m.due) });
      }
      if (milestoneStatus(m) === "done") continue;
      for (const t of tasksOf(m)) {
        if (t.due && t.due <= until && isOpen(t)) {
          items.push({ kind: "task", title: t.title, due: t.due, project, inDays: daysBetween(today, t.due) });
        }
      }
    }
  }
  return items.sort((a, b) => a.due.localeCompare(b.due));
}
