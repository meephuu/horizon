import { useMemo, useState } from "react";
import {
  Check,
  CircleCheck,
  CircleSlash,
  Flag,
  GitCommitHorizontal,
  Play,
  Plus,
  RotateCcw,
  SquareTerminal,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { shortAgo } from "@/lib/dates";
import { recentActivity, type ActivityFilter, type ActivityItem, type ActivityKind } from "@/lib/projects/activity";
import { colorHex, type Project } from "@/lib/projects/model";
import { findTaskRef } from "@/lib/roadmap";
import { useActivity } from "@/store/activity";
import { useCommits } from "@/store/commits";
import { useNav } from "@/store/nav";
import { showRoadmap, useRoadmapView } from "@/store/roadmapView";
import { openClaude } from "@/store/claude";
import { Button } from "@/components/ui/button";
import { TurnOnLogging } from "@/pages/project/TurnOnLogging";
import { EmptyBox } from "./EmptyBox";

const MAX_ROWS = 8;

/** The project an empty card's button acts on: the Focus card's, else the first active one that can be edited. */
function targetProject(projects: Project[], focus: Project | null): Project | undefined {
  return focus ?? projects.find((p) => p.meta.status === "active" && !p.problem);
}

/**
 * Nothing to list yet (decided 2026-12-15: one line and one action). Claude's tab offers to log its sessions where that's
 * off, else to start Claude; the others open a roadmap, where task changes happen.
 */
function EmptyActivity({ projects, focus, filter }: { projects: Project[]; focus: Project | null; filter: Filter }) {
  const openProject = useNav((s) => s.openProject);
  const target = targetProject(projects, focus);
  const [opening, setOpening] = useState(false);

  if (filter === "git") {
    return <EmptyBox>No commits yet. Commits in your projects' git repos show up here.</EmptyBox>;
  }

  if (filter === "claude") {
    const unlogged = projects.find((p) => p.meta.status === "active" && !p.meta.claude.hooks && p.problem?.kind !== "missing-folder");
    if (unlogged) {
      return (
        <EmptyBox action={<TurnOnLogging project={unlogged} />}>
          Claude's sessions aren't logged in <span className="text-muted-foreground">{unlogged.meta.name}</span>, so its
          changes show up as yours.
        </EmptyBox>
      );
    }
    return (
      <EmptyBox
        action={
          target && (
            <Button
              size="sm"
              disabled={opening}
              onClick={async () => {
                setOpening(true);
                // A problem shows as the project page's banner, so go there to show it.
                if (await openClaude(target.path)) openProject(target.path);
                setOpening(false);
              }}
            >
              <SquareTerminal strokeWidth={1.75} />
              Start Claude in {target.meta.name}
            </Button>
          )
        }
      >
        Nothing from Claude yet. Its sessions and the tasks it ticks off show up here.
      </EmptyBox>
    );
  }

  return (
    <EmptyBox
      action={
        target && (
          <Button
            size="sm"
            onClick={() => {
              showRoadmap(target.path);
              openProject(target.path);
            }}
          >
            Open {target.meta.name}'s roadmap
          </Button>
        )
      }
    >
      {filter === "user"
        ? "Nothing from you yet. Tasks you add, start or finish show up here."
        : "No activity yet. Tasks you and Claude add, start or finish show up here."}
    </EmptyBox>
  );
}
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
  commit: GitCommitHorizontal,
};

type Filter = ActivityFilter;
const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["claude", "Claude"],
  ["user", "You"],
  ["git", "Git"],
];

function Row({ item, project, now }: { item: ActivityItem; project: Project; now: number }) {
  const openProject = useNav((s) => s.openProject);
  const Icon = ICON[item.kind];

  const open = () => {
    openProject(project.path);
    // A commit opens the project's Activity tab, where its commits are listed with their files.
    if (item.kind === "commit") return useRoadmapView.getState().update(project.path, () => ({ tab: "activity" }));
    const ref = item.task && findTaskRef(project.roadmap, item.task);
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
            {item.context && <span className={cn("text-subtle", item.kind === "commit" && "font-mono")}> · {item.context}</span>}
          </span>
        </span>
        <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
          <span className="size-1.5 flex-none rounded-full" style={{ background: colorHex(project.meta.color) }} />
          <span className="truncate">{project.meta.name}</span>
        </span>
        <span className={cn("flex min-w-0 items-center gap-1.5", item.source === "claude" ? "text-ember" : "text-muted-foreground")}>
          <span className="truncate">{item.by ?? (item.source === "claude" ? "Claude" : "You")}</span>
          {item.live && <span className="live" aria-label="Session live" />}
        </span>
        <span className="text-right text-2xs text-subtle">{shortAgo(item.t, now)}</span>
      </button>
    </li>
  );
}

/** `focus`: the Focus card's project, which the empty state's button acts on. */
export function ActivityCard({ projects, focus, now }: { projects: Project[]; focus: Project | null; now: number }) {
  const [filter, setFilter] = useState<Filter>("all");
  const logs = useActivity((s) => s.logs);
  const commits = useCommits((s) => s.commits);
  const byPath = useMemo(() => new Map(projects.map((p) => [p.path, p])), [projects]);
  const items = useMemo(
    () =>
      recentActivity(
        projects.flatMap((p) => (logs[p.path] ? [{ path: p.path, events: logs[p.path]! }] : [])),
        now,
        filter,
        MAX_ROWS,
        projects.flatMap((p) => (commits[p.path]?.length ? [{ path: p.path, commits: commits[p.path]! }] : [])),
      ),
    [projects, logs, commits, now, filter],
  );
  const loaded = projects.some((p) => logs[p.path] || commits[p.path]);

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
        loaded && <EmptyActivity projects={projects} focus={focus} filter={filter} />
      )}
    </section>
  );
}
