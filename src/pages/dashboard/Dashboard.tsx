import type { ReactNode } from "react";
import { useNow } from "@/hooks/useNow";
import { FolderPlus } from "lucide-react";
import { greeting, longDate, timeAgo, toISODate } from "@/lib/dates";
import { focusProject } from "@/lib/projects/summary";
import { useProjects } from "@/store/projects";
import { useRecentCommits } from "@/store/commits";
import { useLastActive } from "@/hooks/useLastActive";
import { FocusCard } from "./FocusCard";
import { ProjectsCard } from "./ProjectsCard";
import { DueSoonCard } from "./DueSoonCard";
import { ActivityCard } from "./ActivityCard";
import { CompletedCard } from "./CompletedCard";

/** A card with nothing to show yet. */
function WaitingCard({ title, icon, children, className }: { title: string; icon: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card flex flex-col p-4 ${className ?? ""}`}>
      <h2 className="text-sm font-semibold">{title}</h2>
      <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center">
        <span className="grid size-8 place-items-center rounded-md border border-border-strong bg-muted text-muted-foreground">{icon}</span>
        <p className="max-w-[300px] text-xs text-subtle">{children}</p>
      </div>
    </section>
  );
}

export function Dashboard() {
  const now = useNow();
  const today = toISODate(now);
  const status = useProjects((s) => s.status);
  const error = useProjects((s) => s.error);
  const projects = useProjects((s) => s.projects);

  useRecentCommits(projects);
  const activeAt = useLastActive(projects);
  // "You left off in…": the project with work most recently (roadmap, log or a commit), archived ones left out.
  const lastTouched = projects
    .filter((p) => p.meta.status !== "archived" && activeAt(p))
    .sort((a, b) => (activeAt(b) ?? 0) - (activeAt(a) ?? 0))[0];
  const focus = focusProject(projects, activeAt);

  return (
    <div className="max-w-[1640px] space-y-3 px-6 pt-5 pb-10">
      <div className="flex items-end justify-between pb-1">
        <div>
          <h1>{greeting(now)}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {lastTouched ? (
              <>
                You left off in <span className="text-foreground">{lastTouched.meta.name}</span>{" "}
                {timeAgo(activeAt(lastTouched)!, now.getTime())}.
              </>
            ) : (
              " "
            )}
          </p>
        </div>
        <p className="font-mono text-xs text-subtle">{longDate(now)}</p>
      </div>

      {status === "error" && (
        <section role="alert" className="card border-crimson/60 p-4">
          <p className="text-sm font-semibold">Can't load your projects</p>
          <p className="mt-1 text-xs text-muted-foreground">{error}</p>
        </section>
      )}

      {status === "ready" && projects.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-3 min-[1180px]:grid-cols-12">
            {focus ? (
              <FocusCard project={focus} today={today} />
            ) : (
              <WaitingCard title="Focus" icon={<FolderPlus className="size-4" strokeWidth={1.75} />} className="min-[1180px]:col-span-4">
                No active project with a readable roadmap. Set a project to Active, or fix the problem shown on its card.
              </WaitingCard>
            )}
            <CompletedCard projects={projects} now={now.getTime()} />
          </div>

          <ProjectsCard projects={projects} now={now.getTime()} activeAt={activeAt} />

          <div className="grid grid-cols-1 gap-3 min-[1180px]:grid-cols-12">
            <ActivityCard projects={projects} focus={focus} now={now.getTime()} />
            <DueSoonCard projects={projects} today={today} />
          </div>
        </>
      )}
    </div>
  );
}
