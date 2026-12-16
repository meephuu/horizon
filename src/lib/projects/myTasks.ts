// The My tasks page (decided 2026-12-16): open tasks across active projects, one group per project.
import { taskEntries, type Milestone, type TaskEntry } from "@/lib/roadmap";
import type { Project } from "./model";

export interface MyTask extends TaskEntry {
  milestone: Milestone;
}

export interface MyTaskGroup {
  project: Project;
  tasks: MyTask[];
  inProgress: number;
}

/**
 * Per active project (sidebar order), its in-progress tasks then its todo tasks, each in roadmap order.
 * Paused, done and archived projects, unreadable roadmaps and projects with nothing open are left out.
 * `keep` holds task keys (`path` + ref id) to list even though they're closed now, so a task ticked on the page
 * stays in place until you leave it.
 */
export function myTasks(projects: Project[], keep: ReadonlySet<string> = new Set()): MyTaskGroup[] {
  const groups: MyTaskGroup[] = [];
  for (const project of projects) {
    const r = project.roadmap;
    if (project.meta.status !== "active" || !r) continue;
    const all = r.milestones.flatMap((milestone, i) => taskEntries(r, i).map((e) => ({ ...e, milestone })));
    const kept = (e: MyTask) => e.task.id !== undefined && keep.has(myTaskKey(project.path, e.task.id));
    const doing = all.filter((e) => e.task.status === "in_progress");
    const todo = all.filter((e) => e.task.status === "todo" || (kept(e) && e.task.status !== "in_progress"));
    if (doing.length + todo.length === 0) continue;
    groups.push({ project, tasks: [...doing, ...todo], inProgress: doing.length });
  }
  return groups;
}

export const myTaskKey = (path: string, id: string) => `${path}#${id}`;
