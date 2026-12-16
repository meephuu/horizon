// The Activity page (decided 2026-12-16): every project's timeline as one, like a project's Activity tab, with a
// project filter and All / Claude / You / Git. Reads log.jsonl (store/activity.ts) and `git log` per project.
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronsUpDown, History } from "lucide-react";
import { cn } from "@/lib/utils";
import { toISODate } from "@/lib/dates";
import * as api from "@/lib/projects/api";
import { colorHex, type Project } from "@/lib/projects/model";
import { refreshGit } from "@/lib/projects/refreshGit";
import { projectsTimeline, rangeStart, type SessionRow, type TaskLine, type TimelineFilter } from "@/lib/projects/timeline";
import { findTaskRef } from "@/lib/roadmap";
import { useNow } from "@/hooks/useNow";
import { useActivity } from "@/store/activity";
import { useProjects } from "@/store/projects";
import { useRoadmapView } from "@/store/roadmapView";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/menu";
import { CommitItem, EventItem, FILTERS, PAGE_DAYS, SessionItem, dayHeading } from "@/pages/project/ActivityTab";
import { TaskDrawer } from "@/pages/project/TaskDrawer";

const ALL = "";

/** Each project's commits since `since`, refreshed like the Activity tab's (every 30 s and on focus). */
function useGitLogs(paths: string[], since: number): Record<string, api.GitLog | undefined> {
  const [logs, setLogs] = useState<Record<string, api.GitLog | undefined>>({});
  const key = paths.join("\n");
  useEffect(() => {
    if (!api.isTauri() || !key) return;
    const stops = key.split("\n").map((path) =>
      refreshGit(
        () => api.gitLog(path, since, 500, true),
        (log) => setLogs((s) => ({ ...s, [path]: log })),
        (e) => console.warn(`Couldn't read git for ${path}:`, e),
      ),
    );
    return () => stops.forEach((stop) => stop());
  }, [key, since]);
  return logs;
}

function ProjectTag({ project }: { project: Project }) {
  return (
    <span className="flex max-w-36 flex-none items-center gap-1.5 text-2xs text-subtle">
      <span className="size-1.5 flex-none rounded-full" style={{ background: colorHex(project.meta.color) }} />
      <span className="truncate">{project.meta.name}</span>
    </span>
  );
}

const filterButton =
  "inline-flex h-7 items-center gap-1 rounded-sm border border-border px-2.5 text-xs text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground data-[state=open]:bg-muted";

export function ActivityPage() {
  const now = useNow().getTime();
  const today = toISODate(new Date(now));
  const projects = useProjects((s) => s.projects).filter((p) => p.meta.status !== "archived");
  const logs = useActivity((s) => s.logs);
  const openDrawer = useRoadmapView((s) => s.openDrawer);
  const [days, setDays] = useState(PAGE_DAYS);
  const [filter, setFilter] = useState<TimelineFilter>("all");
  const [only, setOnly] = useState(ALL);
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const [expandAll, setExpandAll] = useState(false);
  const since = rangeStart(now, days);

  const shown = only ? projects.filter((p) => p.path === only) : projects;
  const git = useGitLogs(
    shown.map((p) => p.path),
    since,
  );
  const byPath = new Map(projects.map((p) => [p.path, p]));

  const list = useMemo(
    () => projectsTimeline(shown.map((p) => ({ path: p.path, events: logs[p.path] ?? [], commits: git[p.path]?.commits ?? [] })), now, since, filter),
    // `shown` is rebuilt each render; its paths are what matter.
    [shown.map((p) => p.path).join("\n"), logs, git, now, since, filter],
  );
  const hasOlder = shown.some((p) => logs[p.path]?.some((e) => e.t < since) || git[p.path]?.hasOlder);
  const anyRepo = shown.some((p) => git[p.path]?.isRepo);
  const reading = shown.some((p) => logs[p.path] === undefined);

  const openTask = (path: string, line: TaskLine) => {
    const ref = line.task && findTaskRef(byPath.get(path)?.roadmap ?? null, line.task);
    if (ref) openDrawer(path, ref);
  };
  const rowKey = (path: string, s: SessionRow) => `${path}#${s.id}`;
  const isOpen = (path: string, s: SessionRow) => toggled[rowKey(path, s)] ?? (expandAll || s.live);
  const onlyProject = only ? byPath.get(only) : undefined;

  return (
    <div className="max-w-[1640px] space-y-3 px-6 pt-5 pb-10">
      <h1>Activity</h1>
      <section className="card p-4" aria-labelledby="all-tl-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="all-tl-title" className="text-sm font-semibold">
            Timeline
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger className={filterButton}>
                <span className="max-w-56 truncate">
                  Project: <span className="text-foreground">{onlyProject?.meta.name ?? "All"}</span>
                </span>
                <ChevronDown className="size-3" strokeWidth={1.75} />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="max-h-72 overflow-y-auto">
                <DropdownMenuRadioGroup value={only} onValueChange={setOnly}>
                  <DropdownMenuRadioItem value={ALL}>All projects</DropdownMenuRadioItem>
                  {projects.map((p) => (
                    <DropdownMenuRadioItem key={p.path} value={p.path}>
                      <span className="truncate">{p.meta.name}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="flex rounded-sm border border-border p-0.5 text-xs" role="tablist" aria-label="Source">
              {FILTERS.filter(([f]) => f !== "git" || anyRepo).map(([value, text]) => (
                <button
                  key={value}
                  role="tab"
                  aria-selected={filter === value}
                  onClick={() => setFilter(value)}
                  className={cn("rounded-xs px-2 py-0.5 transition-colors", filter === value ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground")}
                >
                  {text}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="inline-flex h-7 items-center gap-1 rounded-sm px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => {
                setExpandAll(!expandAll);
                setToggled({});
              }}
            >
              <ChevronsUpDown className="size-3.5" strokeWidth={1.75} />
              {expandAll ? "Collapse all" : "Expand all"}
            </button>
          </div>
        </div>

        {list.length === 0 && reading ? (
          <p className="mt-4 text-xs text-subtle">Reading the logs…</p>
        ) : list.length === 0 ? (
          <p className="mt-4 rounded-sm bg-muted px-3 py-6 text-center text-xs text-subtle">
            Nothing {filter === "git" ? "committed" : "logged"} in the last {days} days.
          </p>
        ) : (
          list.map((d) => (
            <div key={d.day}>
              <h3 className="mt-4 px-1 text-xs font-semibold">{dayHeading(d.day, today)}</h3>
              <ul className="mt-2 space-y-1.5">
                {d.rows.map(({ path, row }) => {
                  const project = byPath.get(path);
                  const tag = project && !only ? <ProjectTag project={project} /> : undefined;
                  return row.kind === "session" ? (
                    <SessionItem
                      key={`s-${path}-${row.id}`}
                      session={row}
                      open={isOpen(path, row)}
                      onToggle={() => setToggled({ ...toggled, [rowKey(path, row)]: !isOpen(path, row) })}
                      openTask={(line) => openTask(path, line)}
                      tag={tag}
                    />
                  ) : row.kind === "commit" ? (
                    <CommitItem key={`c-${path}-${row.commit.hash}`} commit={row.commit} branch={git[path]?.branch ?? null} tag={tag} />
                  ) : (
                    <EventItem
                      key={`e-${path}-${row.t}-${row.line.verb}-${row.line.subject}`}
                      line={row.line}
                      onOpen={() => openTask(path, row.line)}
                      tag={tag}
                    />
                  );
                })}
              </ul>
            </div>
          ))
        )}

        {hasOlder && (
          <button
            type="button"
            className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-sm border border-border py-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={() => setDays(days + PAGE_DAYS)}
          >
            <History className="size-3.5" strokeWidth={1.75} />
            Load older activity
          </button>
        )}
      </section>
      <TaskDrawer />
    </div>
  );
}
