import { useState } from "react";
import { AlertTriangle, ArrowUpRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectFolderArt } from "@/components/project-icons";
import { cn } from "@/lib/utils";
import { timeAgo } from "@/lib/dates";
import { problemText, TYPE_LABEL, type Project } from "@/lib/projects/model";
import { focusMilestone, milestoneProgress } from "@/lib/projects/summary";
import { useNav } from "@/store/nav";

const STATUS_NOTE = { paused: "Paused", done: "Done", archived: "Archived" } as const;

function ProjectCard({ project, now, activeAt }: { project: Project; now: number; activeAt: number | null }) {
  const openProject = useNav((s) => s.openProject);
  const { meta } = project;
  const milestone = focusMilestone(project.roadmap);
  const progress = milestone && milestoneProgress(milestone);
  const subtitle = [meta.description, TYPE_LABEL[meta.type]].filter(Boolean).join(" · ");
  const note = meta.status !== "active" ? STATUS_NOTE[meta.status] : activeAt ? timeAgo(activeAt, now) : null;

  return (
    <article className="flex flex-col rounded-lg border border-border bg-background p-3 transition-colors duration-150 ease-out hover:border-border-strong">
      <div className="flex items-center gap-3">
        <ProjectFolderArt color={meta.color} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold">{meta.name}</h3>
          <p className="truncate text-2xs text-subtle">{subtitle}</p>
          {note && <span className="mt-1 block text-2xs text-subtle">{note}</span>}
        </div>
      </div>

      {project.problem ? (
        <p className="mt-2.5 flex min-h-[25px] gap-1.5 text-2xs text-muted-foreground" title={problemText(project.problem)}>
          <AlertTriangle className="size-3.5 flex-none text-ember" strokeWidth={1.75} />
          <span className="line-clamp-2">{problemText(project.problem)}</span>
        </p>
      ) : (
        <>
          <div className="mt-2.5 flex items-baseline justify-between gap-2 text-2xs">
            <span className="truncate text-muted-foreground">{milestone?.title ?? "No active milestone"}</span>
            {progress && <span className="tnum text-subtle">{progress.percent}%</span>}
          </div>
          <div className="meter mt-1">
            <span style={{ width: `${progress?.percent ?? 0}%` }} />
          </div>
        </>
      )}
      <div className="min-h-3 flex-1" />

      <Button size="sm" className="mt-auto w-full bg-card" onClick={() => openProject(project.path)}>
        <ArrowUpRight strokeWidth={1.75} />
        Open
      </Button>
    </article>
  );
}

/** `activeAt`: when each project last saw work (roadmap, log or commit), for the "8 min ago" line. */
export function ProjectsCard({ projects, now, activeAt }: { projects: Project[]; now: number; activeAt: (p: Project) => number | null }) {
  const [tab, setTab] = useState<"active" | "all">("active");
  const [query, setQuery] = useState("");
  const active = projects.filter((p) => p.meta.status === "active");
  const q = query.trim().toLowerCase();
  const shown = (tab === "active" ? active : projects).filter(
    (p) => !q || p.meta.name.toLowerCase().includes(q) || p.meta.description?.toLowerCase().includes(q),
  );

  const tabButton = (value: "active" | "all", text: string, count: number) => (
    <button
      role="tab"
      aria-selected={tab === value}
      onClick={() => setTab(value)}
      className={cn(
        "rounded-xs px-2 py-0.5 transition-colors",
        tab === value ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {text} <span className="tnum text-subtle">{count}</span>
    </button>
  );

  return (
    <section className="card p-4" aria-labelledby="projects-title">
      <div className="flex items-center justify-between">
        <h2 id="projects-title" className="text-sm font-semibold">
          Your projects
        </h2>
        <div className="flex items-center gap-2">
          <div className="flex rounded-sm border border-border p-0.5 text-xs" role="tablist">
            {tabButton("active", "Active", active.length)}
            {tabButton("all", "All", projects.length)}
          </div>
          <label className="flex h-7 items-center gap-1.5 rounded-sm border border-border px-2 text-xs text-subtle focus-within:border-border-strong">
            <Search className="size-3.5" strokeWidth={1.75} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-28 bg-transparent text-foreground placeholder:text-subtle focus:outline-none focus-visible:outline-none"
              placeholder="Search"
              aria-label="Search projects"
            />
          </label>
        </div>
      </div>
      {shown.length ? (
        <div className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {shown.map((p) => (
            <ProjectCard key={p.path} project={p} now={now} activeAt={activeAt(p)} />
          ))}
        </div>
      ) : (
        <p className="mt-3 rounded-sm bg-muted px-3 py-4 text-center text-xs text-subtle">
          {q ? "No projects match your search." : tab === "active" ? "No active projects. See All for paused and finished ones." : "No projects yet."}
        </p>
      )}
    </section>
  );
}
