import { useEffect, useState, type ReactNode } from "react";
import { Activity, FolderPlus, LineChart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { greeting, longDate, timeAgo, toISODate } from "@/lib/dates";
import { focusProject } from "@/lib/projects/summary";
import { useProjects } from "@/store/projects";
import { FocusCard } from "./FocusCard";
import { ProjectsCard } from "./ProjectsCard";
import { DueSoonCard } from "./DueSoonCard";

/** The current time, updated every minute (for "14 min ago" and the date line). */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** A card whose data arrives later (log.jsonl, Step 3). */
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

function Welcome() {
  const addFromPicker = useProjects((s) => s.addFromPicker);
  return (
    <section className="card flex flex-col items-center px-6 py-14 text-center">
      <span className="grid size-10 place-items-center rounded-md border border-border-strong bg-muted">
        <FolderPlus className="size-5 text-muted-foreground" strokeWidth={1.75} />
      </span>
      <h2 className="mt-4 text-sm font-semibold">Add your first project</h2>
      <p className="mt-1 max-w-[380px] text-xs text-muted-foreground">
        Pick any folder: code, uni work or a creative project. Horizon keeps its roadmap in a{" "}
        <span className="font-mono text-foreground">.horizon</span> folder inside it, so you and Claude can both edit it.
      </p>
      <Button variant="sunset" className="mt-5" onClick={addFromPicker}>
        <FolderPlus strokeWidth={1.75} />
        Add project
      </Button>
    </section>
  );
}

export function Dashboard() {
  const now = useNow();
  const today = toISODate(now);
  const status = useProjects((s) => s.status);
  const error = useProjects((s) => s.error);
  const projects = useProjects((s) => s.projects);

  const lastTouched = [...projects]
    .filter((p) => p.roadmapModified)
    .sort((a, b) => (b.roadmapModified ?? 0) - (a.roadmapModified ?? 0))[0];
  const focus = focusProject(projects);

  return (
    <div className="max-w-[1640px] space-y-3 px-6 pt-5 pb-10">
      <div className="flex items-end justify-between pb-1">
        <div>
          <h1>{greeting(now)}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {lastTouched ? (
              <>
                You left off in <span className="text-foreground">{lastTouched.meta.name}</span>{" "}
                {timeAgo(lastTouched.roadmapModified!, now.getTime())}.
              </>
            ) : status === "ready" && projects.length === 0 ? (
              "Let's set up your first project."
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

      {status === "ready" && projects.length === 0 && <Welcome />}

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
            <WaitingCard
              title="Tasks completed"
              icon={<LineChart className="size-4" strokeWidth={1.75} />}
              className="min-h-[300px] min-[1180px]:col-span-8"
            >
              Tasks you and Claude finish each week will show here once activity tracking is on.
            </WaitingCard>
          </div>

          <ProjectsCard projects={projects} now={now.getTime()} />

          <div className="grid grid-cols-1 gap-3 min-[1180px]:grid-cols-12">
            <WaitingCard title="Recent activity" icon={<Activity className="size-4" strokeWidth={1.75} />} className="min-[1180px]:col-span-8">
              Claude sessions, task changes and commits will show here once activity tracking is on.
            </WaitingCard>
            <DueSoonCard projects={projects} today={today} />
          </div>
        </>
      )}
    </div>
  );
}
