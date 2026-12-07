// Project → Overview (design/project-overview.html): which milestone it shows, its task counts and finish
// forecast, the "Next up" list, and the Claude session card. Pure functions: `today` / `now` are passed in.
import { milestoneStatus, taskEntries, type Milestone, type Roadmap, type TaskEntry } from "@/lib/roadmap";
import { addDays, daysBetween } from "@/lib/dates";
import type { LogEvent } from "./activity";
import { compareNext, focusMilestone, milestoneProgress, milestoneStart } from "./summary";
import { sessions, type SessionRow } from "./timeline";

/**
 * The milestone the Overview shows, by index: the one picked in its menu, else the focus milestone (active,
 * due soonest), else the first one not done, else the last. -1 when the roadmap has no milestones.
 */
export function overviewMilestone(r: Roadmap, picked?: number): number {
  if (picked !== undefined && r.milestones[picked]) return picked;
  const focus = focusMilestone(r);
  if (focus) return r.milestones.indexOf(focus);
  const open = r.milestones.findIndex((m) => milestoneStatus(m) !== "done");
  return open >= 0 ? open : r.milestones.length - 1;
}

export interface StatusCounts {
  done: number;
  inProgress: number;
  todo: number;
}

/** Tasks per status, cancelled ones left out (as in the progress). */
export function statusCounts(m: Milestone): StatusCounts {
  const counts: StatusCounts = { done: 0, inProgress: 0, todo: 0 };
  for (const item of m.items) {
    if (item.kind !== "task") continue;
    if (item.status === "done") counts.done++;
    else if (item.status === "in_progress") counts.inProgress++;
    else if (item.status === "todo") counts.todo++;
  }
  return counts;
}

/**
 * When the milestone's tasks would all be done if work goes on at the rate since its start (tasks done per
 * day). Null until something is done, once everything is, or on its first day.
 */
export function finishForecast(r: Roadmap, m: Milestone, createdAt: string, today: string): string | null {
  const { done, total } = milestoneProgress(m);
  if (done === 0 || done >= total) return null;
  const days = daysBetween(milestoneStart(r, m, createdAt), today);
  if (days < 1) return null;
  return addDays(today, Math.ceil((total - done) / (done / days)));
}

/** Open tasks of the milestone in the "next up" order: the first `count`, and how many more there are. */
export function nextUp(r: Roadmap, index: number, count: number): { shown: TaskEntry[]; more: number } {
  const open = taskEntries(r, index)
    .filter(({ task }) => task.status === "todo" || task.status === "in_progress")
    .sort((a, b) => compareNext(a.task, b.task));
  return { shown: open.slice(0, count), more: Math.max(0, open.length - count) };
}

export interface SessionCard {
  session: SessionRow;
  /** Tasks it completed. */
  completed: number;
}

/** The session for the Overview's Claude card: the live one with the most in it, else the one that ended last. */
export function sessionCard(events: LogEvent[], now: number): SessionCard | null {
  const all = sessions(events, now);
  const live = all.filter((s) => s.live).sort((a, b) => b.files.length + b.taskCount - (a.files.length + a.taskCount) || b.start - a.start);
  const session = live[0] ?? [...all].sort((a, b) => b.end - a.end)[0];
  if (!session) return null;
  const completed = new Set(session.tasks.flatMap((l) => (l.icon === "completed" && l.task ? [taskKey(l.task)] : [])));
  return { session, completed: completed.size };
}

const taskKey = (t: { id?: string; title: string }) => t.id ?? `title:${t.title.trim()}`;

/** Tasks a live Claude session is working on (started, ticked or edited, and not finished in it), for "Claude on it". */
export function claudeOnIt(events: LogEvent[], now: number): (task: { id?: string; title: string }) => boolean {
  const keys = new Set<string>();
  for (const s of sessions(events, now)) {
    if (!s.live) continue;
    // Newest first: a task's latest line decides.
    const seen = new Set<string>();
    for (const line of s.tasks) {
      if (!line.task) continue;
      const key = taskKey(line.task);
      if (seen.has(key)) continue;
      seen.add(key);
      if (line.icon !== "completed" && line.icon !== "cancelled" && line.icon !== "deleted") keys.add(key);
    }
  }
  return (task) => keys.has(taskKey(task)) || (!!task.id && keys.has(`title:${task.title.trim()}`));
}
