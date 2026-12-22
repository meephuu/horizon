// Roadmap → Timeline (docs/SPEC.md → 5.4): milestones as bars on a time axis with a "today" line. Click one to open it
// in the List. Done is grey, active is gold with its share of tasks done filled in, planned is an outline; a bar with
// no known end fades out. Milestones without any date are listed below.
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { shortDate } from "@/lib/dates";
import type { Project } from "@/lib/projects/model";
import { axisPercent, roadmapTimeline, type TimelineBar } from "@/lib/projects/roadmapTimeline";
import { milestoneProgress } from "@/lib/projects/summary";
import { milestoneStatus, type Milestone, type Roadmap } from "@/lib/roadmap";
import { useActivity } from "@/store/activity";
import { showMilestone } from "@/store/roadmapView";

const STATUS_WORD = { done: "Done", active: "Active", planned: "Planned" } as const;
const ROW = "grid grid-cols-[200px_minmax(0,1fr)] gap-x-4";

const count = (m: Milestone) => {
  const p = milestoneProgress(m);
  return p.total ? `${p.done}/${p.total}` : "No tasks";
};

function rangeText(m: Milestone, bar: TimelineBar): string {
  if (milestoneStatus(m) === "active") return m.due ? `${shortDate(bar.start)} – due ${shortDate(m.due)}` : `Since ${shortDate(bar.start)}`;
  if (bar.open) return `From ${shortDate(bar.start)}`;
  return bar.start === bar.end ? shortDate(bar.end) : `${shortDate(bar.start)} – ${shortDate(bar.end)}`;
}

export function TimelineView({ project, roadmap, today }: { project: Project; roadmap: Roadmap; today: string }) {
  const log = useActivity((s) => s.logs[project.path]);
  const t = useMemo(() => roadmapTimeline(roadmap, log ?? [], project.meta.createdAt, today), [roadmap, log, project.meta.createdAt, today]);
  // The middle of today, so the line doesn't look like yesterday's end.
  const now = (axisPercent(t, today) + axisPercent(t, today, true)) / 2;
  const open = (index: number) => {
    showMilestone(project.path, index);
    // Once the List has replaced this view.
    requestAnimationFrame(() => document.getElementById(`milestone-${index}`)?.scrollIntoView({ block: "start" }));
  };

  return (
    <section className="card mt-3 p-4" aria-label="Timeline">
      <div className={ROW}>
        <span />
        <div className="relative h-5 font-mono text-2xs text-subtle">
          {t.ticks.map((tick) => {
            const x = axisPercent(t, tick.date);
            // Today's own label wins over a date it would run into.
            if (Math.abs(x - now) < 7 || x > 95) return null;
            return (
              <span key={tick.date} className="absolute top-0 whitespace-nowrap" style={{ left: `${x}%` }}>
                {tick.label}
              </span>
            );
          })}
          <span
            className="absolute top-0 font-sans whitespace-nowrap text-foreground"
            style={{ left: `${now}%`, transform: `translateX(-${now}%)` }}
          >
            Today
          </span>
        </div>
      </div>

      <ul>
        {t.bars.map((bar) => {
          const m = roadmap.milestones[bar.index];
          const status = milestoneStatus(m);
          const left = axisPercent(t, bar.start);
          const width = axisPercent(t, bar.end, true) - left;
          return (
            <li key={m.id ?? `@${bar.index}`}>
              <button
                type="button"
                className={cn(ROW, "group w-full items-stretch rounded-sm text-left")}
                title={`Open ${m.title} in the list`}
                onClick={() => open(bar.index)}
              >
                <span className="min-w-0 py-2">
                  <span className={cn("block truncate text-sm group-hover:text-foreground", status === "done" ? "text-muted-foreground" : "font-medium")}>{m.title}</span>
                  <span className="block truncate text-2xs text-subtle">
                    {STATUS_WORD[status]} · <span className="tnum">{count(m)}</span>
                  </span>
                </span>
                <span className="relative block min-h-[50px]">
                  {t.ticks.map((tick) => (
                    <span key={tick.date} aria-hidden className="absolute inset-y-0 w-px bg-border" style={{ left: `${axisPercent(t, tick.date)}%` }} />
                  ))}
                  <span
                    className={cn(
                      "absolute top-2 h-[18px] min-w-[6px] overflow-hidden rounded-xs transition-[filter] duration-150 group-hover:brightness-125",
                      status === "done" && "bg-border-strong",
                      status === "active" && "border border-gold/50 bg-gold/10",
                      status === "planned" && "border border-dashed border-subtle bg-card",
                      bar.open && "[mask-image:linear-gradient(90deg,#000_65%,transparent)]",
                    )}
                    style={{ left: `${left}%`, width: `${width}%` }}
                  >
                    {status === "active" && <span className="absolute inset-y-0 left-0 bg-gold/40" style={{ width: `${milestoneProgress(m).percent}%` }} />}
                  </span>
                  {/* Under the bar, kept inside the axis: it hangs from the bar's end when the bar starts far right. */}
                  <span
                    className="absolute top-[30px] font-mono text-2xs whitespace-nowrap text-subtle"
                    style={left > 70 ? { right: `${Math.max(0, 100 - left - width)}%` } : { left: `${left}%` }}
                  >
                    {rangeText(m, bar)}
                  </span>
                  <span aria-hidden className="absolute inset-y-0 border-l border-dashed border-muted-foreground" style={{ left: `${now}%` }} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {t.undated.length > 0 && (
        <div className={cn("border-t border-border pt-3", t.bars.length > 0 && "mt-3")}>
          <p className="text-2xs text-subtle">No dates</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {t.undated.map((index) => {
              const m = roadmap.milestones[index];
              return (
                <li key={m.id ?? `@${index}`}>
                  <button
                    type="button"
                    className="flex max-w-[320px] items-center gap-2 rounded-sm bg-muted px-2.5 py-1.5 text-xs transition-colors hover:bg-border-strong"
                    title={`Open ${m.title} in the list`}
                    onClick={() => open(index)}
                  >
                    <span className="truncate">{m.title}</span>
                    <span className="flex-none text-2xs text-subtle">
                      {STATUS_WORD[milestoneStatus(m)]} · <span className="tnum">{count(m)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
