import type { CSSProperties } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectFolderIcon } from "@/components/project-icons";
import { cn } from "@/lib/utils";
import { shortDate } from "@/lib/dates";
import { problemText, type Project } from "@/lib/projects/model";
import {
  focusMilestone,
  milestoneProgress,
  milestoneTimeline,
  nextTasks,
  paceText,
  type Timeline,
} from "@/lib/projects/summary";
import { taskPriority, type Task } from "@/lib/roadmap";
import { useNav } from "@/store/nav";

function daysLeftText(days: number): string {
  if (days > 1) return `${days} days left`;
  if (days === 1) return "1 day left";
  if (days === 0) return "due today";
  return `${-days} day${days === -1 ? "" : "s"} overdue`;
}

const PRIORITY_LABEL = { high: "High", medium: "Medium", low: "Low" } as const;

function HorizonLine({ t, percentDone }: { t: Timeline; percentDone: number }) {
  const p = `${(t.elapsed * 100).toFixed(1)}%`;
  // The "today" label would collide with the start and end dates near the edges.
  const showToday = t.elapsed > 0.14 && t.elapsed < 0.86;
  const todayDay = t.elapsed * t.spanDays;
  return (
    <>
      <div
        className="horizon"
        style={{ "--p": p } as CSSProperties}
        role="img"
        aria-label={`Milestone timeline: today is ${Math.round(t.elapsed * 100)} percent of the way from ${shortDate(t.start)} to ${shortDate(t.due)}; ${percentDone} percent of tasks are done`}
      >
        <div className="track" />
        <div className="pace" />
        <div className="fill" />
        <div className="tip" />
        <div className="ticks">
          {t.weekTicks.map((d) => (
            <i key={d} className={cn(d <= todayDay && "past")} style={{ left: `${(d / t.spanDays) * 100}%` }} />
          ))}
        </div>
      </div>
      <div className="relative h-4 font-mono text-2xs text-subtle">
        <span className="absolute left-0">{shortDate(t.start)}</span>
        {showToday && (
          <span className="absolute -translate-x-1/2" style={{ left: p }}>
            today
          </span>
        )}
        <span className="absolute right-0">{shortDate(t.due)}</span>
      </div>
      <p className="mt-1 text-2xs text-subtle">{t.daysLeft < 0 ? `Past the due date by ${-t.daysLeft} days` : paceText(t.aheadBy)}</p>
    </>
  );
}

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
            // No due date (fine for projects done for fun): the same eclipse line and sun, at the share of tasks done.
            <div
              className="horizon progress-only mt-1"
              style={{ "--p": `${progress.percent}%` } as CSSProperties}
              role="img"
              aria-label={`${progress.percent} percent of tasks done`}
            >
              <div className="track" />
              <div className="fill" />
              <div className="tip" />
            </div>
          )}
          <ul className="mt-3 space-y-1.5 border-t border-border pt-3">
            {next.length ? (
              next.map((t, i) => <NextTask key={`${t.id}-${i}`} task={t} />)
            ) : (
              <li className="px-1 py-1 text-xs text-subtle">
                {progress.total ? "Every task in this milestone is done." : "No tasks in this milestone yet."}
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
