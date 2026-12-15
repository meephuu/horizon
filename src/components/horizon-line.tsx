// The milestone's horizon line (DESIGN.md → horizon line), used by the Dashboard's focus card and the project
// Overview: the eclipse fill and the sun up to today, a dashed pace notch, one tick per week, dates under it.
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { shortDate } from "@/lib/dates";
import { paceText, type Timeline } from "@/lib/projects/summary";

export function daysLeftText(days: number): string {
  if (days > 1) return `${days} days left`;
  if (days === 1) return "1 day left";
  if (days === 0) return "due today";
  return `${-days} day${days === -1 ? "" : "s"} overdue`;
}

/** The line for a milestone with a due date, with the pace under it. `note` follows the pace ("· at this rate…"); `className` replaces the pace line's top margin. */
export function HorizonLine({ t, percentDone, note, className }: { t: Timeline; percentDone: number; note?: string; className?: string }) {
  const p = `${(t.elapsed * 100).toFixed(1)}%`;
  // The "today" label would collide with the start and end dates near the edges.
  const showToday = t.elapsed > 0.14 && t.elapsed < 0.86;
  const todayDay = t.elapsed * t.spanDays;
  const pace = percentDone === 100 ? "Every task is done" : t.daysLeft < 0 ? `Past the due date by ${-t.daysLeft} days` : paceText(t.aheadBy);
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
        <div className="halo">
          <div className="glow" />
        </div>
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
      <p className={cn(className ?? "mt-1", "text-2xs text-subtle")}>
        {pace}
        {note && percentDone < 100 && ` · ${note}`}
      </p>
    </>
  );
}

/** No due date (fine for projects done for fun): the same eclipse line and sun, at the share of tasks done. */
export function ProgressLine({ percent }: { percent: number }) {
  return (
    <div className="horizon progress-only mt-1" style={{ "--p": `${percent}%` } as CSSProperties} role="img" aria-label={`${percent} percent of tasks done`}>
      <div className="track" />
      <div className="fill" />
      <div className="halo">
        <div className="glow" />
      </div>
      <div className="tip" />
    </div>
  );
}
