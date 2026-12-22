// Search (the Ctrl+K popup, decided 2026-12-16): find projects and tasks by name across the project list.
import { taskEntries, type Milestone, type TaskEntry } from "@/lib/roadmap";
import type { Project } from "./model";

export interface TaskHit extends TaskEntry {
  project: Project;
  milestone: Milestone;
}

export interface SearchResults {
  projects: Project[];
  tasks: TaskHit[];
}

/** Every word of the query appears in the text (case-insensitive). */
export function matches(text: string, words: string[]): boolean {
  const t = text.toLowerCase();
  return words.every((w) => t.includes(w));
}

const STATUS_RANK = { in_progress: 0, todo: 1, done: 2, cancelled: 3 } as const;

/**
 * Projects (archived left out) whose name matches, and their tasks whose title matches: open tasks before closed
 * ones, titles that start with the query first, then project and roadmap order. An empty query finds nothing.
 */
export function search(projects: Project[], query: string, maxTasks = 8): SearchResults {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return { projects: [], tasks: [] };
  const listed = projects.filter((p) => p.meta.status !== "archived");
  const first = words.join(" ");
  const tasks: TaskHit[] = [];
  for (const project of listed) {
    const r = project.roadmap;
    if (!r) continue;
    r.milestones.forEach((milestone, i) => {
      for (const e of taskEntries(r, i)) if (matches(e.task.title, words)) tasks.push({ ...e, project, milestone });
    });
  }
  const starts = (h: TaskHit) => (h.task.title.toLowerCase().startsWith(first) ? 0 : 1);
  // Array.prototype.sort is stable, so ties keep project and roadmap order.
  tasks.sort((a, b) => STATUS_RANK[a.task.status] - STATUS_RANK[b.task.status] || starts(a) - starts(b));
  return { projects: listed.filter((p) => matches(p.meta.name, words)), tasks: tasks.slice(0, maxTasks) };
}
