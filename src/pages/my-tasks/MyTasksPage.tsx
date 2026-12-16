import { useState } from "react";
import { cn } from "@/lib/utils";
import { shortDate, todayISO } from "@/lib/dates";
import { myTaskKey, myTasks, type MyTask, type MyTaskGroup } from "@/lib/projects/myTasks";
import { isReadOnly, subtasks, taskPriority } from "@/lib/roadmap";
import { useNav } from "@/store/nav";
import { useProjects } from "@/store/projects";
import { showRoadmap, useRoadmapView } from "@/store/roadmapView";
import { Button } from "@/components/ui/button";
import { ProjectFolderIcon } from "@/components/project-icons";
import { roadmapActions } from "@/pages/project/actions";
import { PRIORITY_CLASS, PRIORITY_LABEL, StatusDot, nextStatus } from "@/pages/project/parts";
import { TaskDrawer } from "@/pages/project/TaskDrawer";
import { EmptyBox } from "@/pages/dashboard/EmptyBox";

/** task · milestone · subtasks · priority · due */
const COLS = "grid-cols-[minmax(0,1fr)_minmax(0,160px)_48px_56px_56px]";

function Row({ path, item, readOnly, today, onTicked }: { path: string; item: MyTask; readOnly: boolean; today: string; onTicked: (id: string) => void }) {
  const { task, ref, milestone } = item;
  const openDrawer = useRoadmapView((s) => s.openDrawer);
  const subs = subtasks(task);
  const closed = task.status === "done" || task.status === "cancelled";
  const overdue = !closed && task.due !== undefined && task.due < today;
  const priority = taskPriority(task);

  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        aria-label={`Open ${task.title}`}
        className={cn("grid min-h-10 cursor-pointer items-center gap-2 rounded-sm bg-muted px-2.5 py-2 transition-colors duration-150 hover:bg-[#1f1c21]", COLS)}
        onClick={() => openDrawer(path, ref)}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            openDrawer(path, ref);
          }
        }}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            disabled={readOnly}
            className="grid size-5 flex-none place-items-center rounded-full disabled:cursor-default"
            title={readOnly ? undefined : "Click: done · Shift+click: in progress"}
            aria-label={`Status: ${task.status.replace("_", " ")}. Click to mark done, Shift+click for in progress`}
            onClick={(e) => {
              e.stopPropagation();
              const status = nextStatus(task.status, e.shiftKey);
              if (status === "done" && task.id) onTicked(task.id);
              roadmapActions(path).updateTask(ref, { status });
            }}
          >
            <StatusDot status={task.status} />
          </button>
          <span className={cn("truncate", closed && "text-muted-foreground line-through decoration-subtle")}>{task.title}</span>
        </span>
        <span className="truncate text-2xs text-subtle">{milestone.title}</span>
        <span className="tnum text-2xs text-muted-foreground">{subs.length ? `${subs.filter((s) => s.done).length}/${subs.length}` : ""}</span>
        <span className={cn("text-2xs", PRIORITY_CLASS[priority])}>{closed ? "" : PRIORITY_LABEL[priority]}</span>
        <span className={cn("font-mono text-2xs", overdue ? "text-ember" : "text-muted-foreground")} title={overdue ? "Overdue" : undefined}>
          {!closed && task.due ? shortDate(task.due) : ""}
        </span>
      </div>
    </li>
  );
}

function ProjectCard({ group, today, onTicked }: { group: MyTaskGroup; today: string; onTicked: (path: string, id: string) => void }) {
  const { project, tasks, inProgress } = group;
  const openProject = useNav((s) => s.openProject);
  const readOnly = !project.roadmap || isReadOnly(project.roadmap);
  // Not `tasks.length - inProgress`: a task ticked on the page stays listed but no longer counts.
  const todo = tasks.filter((t) => t.task.status === "todo").length;
  const counts = [inProgress && `${inProgress} in progress`, todo && `${todo} todo`].filter(Boolean).join(" · ");

  return (
    <section className="card p-4" aria-label={project.meta.name}>
      <div className="flex items-center gap-2.5">
        <ProjectFolderIcon color={project.meta.color} />
        <h2 className="min-w-0 truncate text-sm font-semibold">{project.meta.name}</h2>
        <span className="flex-1 text-2xs text-subtle">{counts}</span>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            showRoadmap(project.path);
            openProject(project.path);
          }}
        >
          Open roadmap
        </Button>
      </div>
      <ul className="mt-2 space-y-1">
        {tasks.map((t) => (
          <Row
            key={`${t.ref.milestone}:${t.ref.item}`}
            path={project.path}
            item={t}
            readOnly={readOnly}
            today={today}
            onTicked={(id) => onTicked(project.path, id)}
          />
        ))}
      </ul>
    </section>
  );
}

/** Open tasks across active projects (docs/NEXT.md → Step 5, decided 2026-12-16). */
export function MyTasksPage() {
  const projects = useProjects((s) => s.projects);
  const status = useProjects((s) => s.status);
  // Tasks ticked done here stay listed (struck through) until you leave the page, so a slip is easy to undo.
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set());
  const groups = myTasks(projects, ticked);
  const today = todayISO();

  return (
    <div className="max-w-[1640px] space-y-3 px-6 pt-5 pb-10">
      <h1>My tasks</h1>
      {status === "ready" &&
        (groups.length ? (
          groups.map((g) => (
            <ProjectCard
              key={g.project.path}
              group={g}
              today={today}
              onTicked={(path, id) => setTicked((s) => new Set(s).add(myTaskKey(path, id)))}
            />
          ))
        ) : (
          <section className="card p-4">
            <EmptyBox>Nothing open right now. Todo and in-progress tasks from your active projects show up here.</EmptyBox>
          </section>
        ))}
      <TaskDrawer />
    </div>
  );
}
