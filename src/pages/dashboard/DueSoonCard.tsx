import { Flag } from "lucide-react";
import { cn } from "@/lib/utils";
import { dateBadge } from "@/lib/dates";
import { COLOR_HEX, type Project } from "@/lib/projects/model";
import { dueSoon } from "@/lib/projects/summary";
import { useNav } from "@/store/nav";

const MAX_ITEMS = 6;

function whenText(inDays: number): string | null {
  if (inDays < 0) return `${-inDays} day${inDays === -1 ? "" : "s"} overdue`;
  if (inDays === 0) return "Today";
  if (inDays === 1) return "Tomorrow";
  return null;
}

export function DueSoonCard({ projects, today }: { projects: Project[]; today: string }) {
  const openProject = useNav((s) => s.openProject);
  const items = dueSoon(projects, today);

  return (
    <section className="card p-4 min-[1180px]:col-span-4" aria-labelledby="due-title">
      <div className="flex items-center justify-between">
        <h2 id="due-title" className="text-sm font-semibold">
          Due soon
        </h2>
        <span className="text-2xs text-subtle">Next 7 days</span>
      </div>
      {items.length ? (
        <ul className="mt-2 space-y-1.5">
          {items.slice(0, MAX_ITEMS).map((item, i) => {
            const badge = dateBadge(item.due);
            const urgent = item.inDays <= 1;
            const when = whenText(item.inDays);
            return (
              <li key={`${item.project.path}-${item.kind}-${item.title}-${i}`}>
                <button
                  className="flex w-full items-center gap-3 rounded-sm bg-muted px-2.5 py-2 text-left transition-colors duration-150 ease-out hover:bg-border"
                  onClick={() => openProject(item.project.path)}
                >
                  <div className="w-9 flex-none text-center leading-none">
                    <p className={cn("font-mono text-2xs", urgent ? "text-ember" : "text-subtle")}>{badge.month}</p>
                    <p className={cn("tnum mt-0.5 text-base font-semibold", urgent && "text-ember")}>{badge.day}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate">
                      {item.kind === "milestone" && <Flag className="size-3.5 flex-none text-muted-foreground" strokeWidth={1.75} />}
                      <span className="truncate">{item.title}</span>
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-2xs text-subtle">
                      <span className="size-1.5 flex-none rounded-full" style={{ background: COLOR_HEX[item.project.meta.color] }} />
                      <span className="truncate">{item.project.meta.name}</span>
                      {when && <span className={cn("flex-none", item.inDays < 0 && "text-ember")}>· {when}</span>}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
          {items.length > MAX_ITEMS && (
            <li className="px-1 pt-1 text-2xs text-subtle">and {items.length - MAX_ITEMS} more</li>
          )}
        </ul>
      ) : (
        <p className="mt-2 rounded-sm bg-muted px-3 py-6 text-center text-xs text-subtle">Nothing due in the next 7 days.</p>
      )}
    </section>
  );
}
