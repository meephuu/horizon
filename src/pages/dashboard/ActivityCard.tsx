import { useMemo, useState } from "react";
import {
  Check,
  CircleCheck,
  CircleSlash,
  Flag,
  Play,
  Plus,
  RotateCcw,
  SquareTerminal,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { shortAgo } from "@/lib/dates";
import { recentActivity, type ActivityItem, type ActivityKind } from "@/lib/projects/activity";
import type { Source } from "@/lib/projects/changes";
import { COLOR_HEX, type Project } from "@/lib/projects/model";
import type { Roadmap, TaskRef } from "@/lib/roadmap";
import { useActivity } from "@/store/activity";
import { useNav } from "@/store/nav";
import { useRoadmapView } from "@/store/roadmapView";

const MAX_ROWS = 8;
const COLS = "grid-cols-[minmax(0,1fr)_22%_14%_84px]";

const ICON: Record<ActivityKind, LucideIcon> = {
  ticked: Check,
  started: Play,
  completed: CircleCheck,
  reopened: RotateCcw,
  cancelled: CircleSlash,
  added: Plus,
  deleted: Trash2,
  milestone: Flag,
  session: SquareTerminal,
};

type Filter = Source | "all";
const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["claude", "Claude"],
  ["user", "You"],
];

/** Where a logged task is in the roadmap now: by ID, else by title. */
function findRef(r: Roadmap | null, task: { id?: string; title: string }): TaskRef | undefined {
  if (!r) return undefined;
  const title = task.title.trim();
  for (const pass of ["id", "title"] as const) {
    for (const [m, milestone] of r.milestones.entries()) {
      for (const [i, item] of milestone.items.entries()) {
        if (item.kind !== "task") continue;
        if (pass === "id" ? task.id && item.id === task.id : !task.id && item.title.trim() === title) return { id: item.id, milestone: m, item: i };
      }
    }
  }
  return undefined;
}

function Row({ item, project, now }: { item: ActivityItem; project: Project; now: number }) {
  const openProject = useNav((s) => s.openProject);
  const Icon = ICON[item.kind];

  const open = () => {
    openProject(project.path);
    const ref = item.task && findRef(project.roadmap, item.task);
    if (!ref) return;
    const view = useRoadmapView.getState();
    view.update(project.path, () => ({ tab: "roadmap" }));
    view.openDrawer(project.path, ref);
  };

  return (
    <li>
      <button
        onClick={open}
        className={cn(
          "grid w-full items-center rounded-sm bg-muted px-2.5 py-2 text-left transition-colors duration-150 ease-out hover:bg-border",
          COLS,
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Icon className="size-3.5 flex-none text-muted-foreground" strokeWidth={1.75} />
          <span className="truncate">
            {item.verb}
            {item.kind === "session" ? " · " : " "}
            <span className="text-foreground">{item.subject}</span>
            {item.context && <span className="text-subtle"> · {item.context}</span>}
          </span>
        </span>
        <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
          <span className="size-1.5 flex-none rounded-full" style={{ background: COLOR_HEX[project.meta.color] }} />
          <span className="truncate">{project.meta.name}</span>
        </span>
        <span className={cn("flex items-center gap-1.5", item.source === "claude" ? "text-ember" : "text-muted-foreground")}>
          {item.source === "claude" ? "Claude" : "You"}
          {item.live && <span className="live" aria-label="Session live" />}
        </span>
        <span className="text-right text-2xs text-subtle">{shortAgo(item.t, now)}</span>
      </button>
    </li>
  );
}

export function ActivityCard({ projects, now }: { projects: Project[]; now: number }) {
  const [filter, setFilter] = useState<Filter>("all");
  const logs = useActivity((s) => s.logs);
  const byPath = useMemo(() => new Map(projects.map((p) => [p.path, p])), [projects]);
  const items = useMemo(
    () =>
      recentActivity(
        projects.flatMap((p) => (logs[p.path] ? [{ path: p.path, events: logs[p.path]! }] : [])),
        now,
        filter,
        MAX_ROWS,
      ),
    [projects, logs, now, filter],
  );
  const loaded = projects.some((p) => logs[p.path]);

  return (
    <section className="card p-4 min-[1180px]:col-span-8" aria-labelledby="activity-title">
      <div className="flex items-center justify-between">
        <h2 id="activity-title" className="text-sm font-semibold">
          Recent activity
        </h2>
        <div className="flex rounded-sm border border-border p-0.5 text-xs" role="tablist" aria-label="Who">
          {FILTERS.map(([value, text]) => (
            <button
              key={value}
              role="tab"
              aria-selected={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                "rounded-xs px-2 py-0.5 transition-colors",
                filter === value ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {text}
            </button>
          ))}
        </div>
      </div>
      {items.length ? (
        <>
          <div className={cn("mt-2 grid px-2.5 pb-1.5 text-2xs text-subtle", COLS)} aria-hidden="true">
            <span>What happened</span>
            <span>Project</span>
            <span>By</span>
            <span className="text-right">When</span>
          </div>
          <ul className="space-y-1.5">
            {items.map((item, i) => {
              const project = byPath.get(item.path);
              return project && <Row key={`${item.path}-${item.t}-${i}`} item={item} project={project} now={now} />;
            })}
          </ul>
        </>
      ) : (
        <p className="mt-2 rounded-sm bg-muted px-3 py-6 text-center text-xs text-subtle">
          {!loaded
            ? " "
            : filter === "claude"
              ? "Nothing from Claude yet. Turn on “Log Claude's sessions” in a project's Start Claude menu."
              : filter === "user"
                ? "Nothing from you yet. Changes you make to tasks show up here."
                : "No activity yet. Task changes from you and Claude show up here."}
        </p>
      )}
    </section>
  );
}
