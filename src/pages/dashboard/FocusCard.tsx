import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HorizonLine, ProgressLine, daysLeftText } from "@/components/horizon-line";
import { ProjectFolderIcon } from "@/components/project-icons";
import { cn } from "@/lib/utils";
import { shortDate } from "@/lib/dates";
import { problemText, type Project } from "@/lib/projects/model";
import { focusMilestone, milestoneProgress, milestoneTimeline, nextTasks } from "@/lib/projects/summary";
import { taskPriority, type Task } from "@/lib/roadmap";
import { useNav } from "@/store/nav";
import { showAddTask } from "@/store/roadmapView";
import { Plus } from "lucide-react";

const PRIORITY_LABEL = { high: "High", medium: "Medium", low: "Low" } as const;

function NextTask({ task }: { task: Task }) {
  const doing = task.status === "in_progress";
  const priority = taskPriority(task);
  return (
    <li className="flex items-center gap-2.5 rounded-sm bg-muted px-2.5 py-2">
      <span className={cn("st", doing && "prog")} aria-label={doing ? "In progress" : "Todo"} />
      <span className="flex-1 truncate">{task.title}</span>
      <span className="flex-none text-2xs text-subtle">
        {doing ? "In progress" : priority === "medium" ? "Next" : `Next · ${PRIORITY_LABEL[priority]}`}
      </span>
    </li>
  );
}

export function FocusCard({ project, today }: { project: Project; today: string }) {
  const openProject = useNav((s) => s.openProject);
  const roadmap = project.roadmap;
  const milestone = focusMilestone(roadmap);
  const progress = milestone && milestoneProgress(milestone);
  const timeline = roadmap && milestone ? milestoneTimeline(roadmap, milestone, project.meta.createdAt, today) : null;
  const next = milestone ? nextTasks(milestone, 3) : [];

  let subtitle = "No active milestone";
  if (milestone) {
    const parts = [milestone.title];
    if (milestone.due) parts.push(`due ${shortDate(milestone.due)}`, daysLeftText(timeline?.daysLeft ?? 0));
    subtitle = parts.join(" · ");
  }

  return (
    <section className="card flex flex-col p-4 min-[1180px]:col-span-4" aria-labelledby="focus-title">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid size-8 flex-none place-items-center rounded-md border border-border-strong bg-muted">
          <ProjectFolderIcon color={project.meta.color} />
        </span>
        <div className="min-w-0">
          <h2 id="focus-title" className="truncate text-sm font-semibold">
            {project.meta.name}
          </h2>
          <p className="truncate text-2xs text-subtle">{subtitle}</p>
        </div>
      </div>

      {project.problem && (
        <p className="mt-4 flex gap-2 rounded-sm border border-border-strong bg-muted px-2.5 py-2 text-xs text-muted-foreground">
          <AlertTriangle className="mt-px size-3.5 flex-none text-ember" strokeWidth={1.75} />
          {problemText(project.problem)}
        </p>
      )}

      {milestone && progress ? (
        <>
          <div className="mt-4 flex items-baseline justify-between">
            <span className="num">{progress.percent}%</span>
            <span className="text-2xs text-muted-foreground">
              <span className="tnum text-foreground">{progress.done}</span> of <span className="tnum">{progress.total}</span> tasks
            </span>
          </div>
          {timeline ? (
            <HorizonLine t={timeline} percentDone={progress.percent} />
          ) : (
            <ProgressLine percent={progress.percent} />
          )}
          <ul className="mt-3 space-y-1.5 border-t border-border pt-3">
            {next.length ? (
              next.map((t, i) => <NextTask key={`${t.id}-${i}`} task={t} />)
            ) : (
              <li className="flex items-center justify-between gap-3 px-1 py-1 text-xs text-subtle">
                {progress.total ? "Every task in this milestone is done." : "No tasks in this milestone yet."}
                {roadmap && !project.problem && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      showAddTask(project.path, roadmap.milestones.indexOf(milestone));
                      openProject(project.path);
                    }}
                  >
                    <Plus strokeWidth={1.75} />
                    Add a task
                  </Button>
                )}
              </li>
            )}
          </ul>
        </>
      ) : (
        !project.problem && (
          <p className="mt-4 text-xs text-muted-foreground">
            Mark a milestone in <span className="font-mono text-foreground">roadmap.md</span> with{" "}
            <span className="font-mono text-foreground">status:active</span> to follow it here.
          </p>
        )
      )}

      <div className="mt-auto flex gap-2 pt-3">
        <Button className="flex-1" onClick={() => openProject(project.path)}>
          Open project
        </Button>
      </div>
    </section>
  );
}
