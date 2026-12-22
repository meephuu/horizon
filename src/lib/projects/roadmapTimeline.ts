// The Roadmap's Timeline view (docs/SPEC.md → 5.4): where each milestone sits on a time axis. Hobby projects rarely
// have dates, so it uses what's there (start:, due:) and fills the rest in from the activity log, never asking for more.
import { addDays, dayMs, daysBetween, shortDate, toISODate } from "@/lib/dates";
import { milestoneStatus, type Milestone, type Roadmap } from "@/lib/roadmap";
import type { LogEvent } from "./activity";

export interface TimelineBar {
  /** The milestone's place in the roadmap. */
  index: number;
  start: string;
  end: string;
  /** Nobody knows when it ends: the bar fades out. */
  open: boolean;
}

export interface TimelineTick {
  date: string;
  label: string;
}

export interface RoadmapTimeline {
  bars: TimelineBar[];
  /** Milestones with nothing to place them by, by index. */
  undated: number[];
  /** The axis: first and last day shown. */
  from: string;
  to: string;
  ticks: TimelineTick[];
}

/** How far a planned or done milestone with only a start reaches before it fades out. */
const OPEN_DAYS = 14;
/** The axis never shows less than this, so a few days don't look like months. */
const MIN_DAYS = 28;

const max = (a: string, b: string) => (a > b ? a : b);
const min = (a: string, b: string) => (a < b ? a : b);
const dayOf = (e: LogEvent) => toISODate(new Date(e.t));

/** The first day the log mentions one of the milestone's tasks being worked on, and the day it was finished. */
function logged(m: Milestone, events: readonly LogEvent[]): { first?: string; done?: string } {
  const ids = new Set(m.items.flatMap((i) => (i.kind === "task" && i.id ? [i.id] : [])));
  let first: string | undefined;
  let lastTask: string | undefined;
  let marked: string | undefined;
  for (const e of events) {
    if (e.type === "milestone_changed" && e.change === "status" && e.to === "done" && e.title === m.title) marked = dayOf(e);
    if (!e.taskId || !ids.has(e.taskId)) continue;
    if (e.type !== "task_status" && e.type !== "subtask_done") continue;
    first ??= dayOf(e);
    if (e.type === "task_status" && e.to === "done") lastTask = dayOf(e);
  }
  return { first, done: marked ?? lastTask };
}

function place(r: Roadmap, index: number, events: readonly LogEvent[], createdAt: string, today: string): Omit<TimelineBar, "index"> | null {
  const m = r.milestones[index];
  const log = logged(m, events);
  const status = milestoneStatus(m);

  if (status === "done") {
    // Without a logged day, a finished milestone ended by its due date, or when the next one started.
    const next = r.milestones.slice(index + 1).find((n) => n.start && (!m.start || n.start >= m.start));
    const end = log.done ?? m.due ?? (m.start ? next?.start : undefined);
    const start = m.start ?? log.first ?? end;
    if (!start) return null;
    // It has ended, only nobody wrote down when.
    if (!end) return { start, end: max(start, min(addDays(start, OPEN_DAYS), today)), open: true };
    return { start: min(start, end), end, open: false };
  }
  if (status === "active") {
    const known = m.start ?? log.first ?? r.milestones[index - 1]?.due ?? createdAt.slice(0, 10);
    const start = min(known || today, today);
    // Past its due date it's simply still going.
    return { start, end: m.due ? max(m.due, today) : today, open: !m.due || m.due < today };
  }
  if (m.start && m.due) return { start: min(m.start, m.due), end: m.due, open: false };
  if (m.start) return { start: m.start, end: addDays(m.start, OPEN_DAYS), open: true };
  if (m.due) return { start: m.due, end: m.due, open: false };
  return null;
}

/** Weeks when the axis is short, months when it's longer, with at most about ten labels. */
function axisTicks(from: string, to: string): TimelineTick[] {
  const days = daysBetween(from, to);
  const out: TimelineTick[] = [];
  if (days <= 98) {
    const step = days <= 63 ? 7 : 14;
    const weekday = new Date(dayMs(from)).getDay();
    for (let d = addDays(from, (8 - weekday) % 7); d <= to; d = addDays(d, step)) out.push({ date: d, label: shortDate(d) });
    return out;
  }
  const step = Math.max(1, Math.ceil(days / 30.4 / 10));
  const [y, m] = from.split("-").map(Number);
  for (let i = from.endsWith("-01") ? 0 : 1; ; i += step) {
    const d = toISODate(new Date(y, m - 1 + i, 1));
    if (d > to) return out;
    const month = shortDate(d).slice(0, 3);
    out.push({ date: d, label: d.slice(5, 7) === "01" ? `${month} ${d.slice(0, 4)}` : month });
  }
}

export function roadmapTimeline(r: Roadmap, events: readonly LogEvent[], createdAt: string, today: string): RoadmapTimeline {
  const bars: TimelineBar[] = [];
  const undated: number[] = [];
  r.milestones.forEach((_, index) => {
    const p = place(r, index, events, createdAt, today);
    if (p) bars.push({ index, ...p });
    else undated.push(index);
  });
  let from = bars.reduce((d, b) => min(d, b.start), today);
  let to = bars.reduce((d, b) => max(d, b.end), today);
  const short = MIN_DAYS - daysBetween(from, to);
  if (short > 0) to = addDays(to, short);
  // A little air on both sides, so the first and last bar don't touch the edges.
  const pad = Math.max(1, Math.round(daysBetween(from, to) * 0.03));
  from = addDays(from, -pad);
  to = addDays(to, pad);
  return { bars, undated, from, to, ticks: axisTicks(from, to) };
}

/** Where a day starts on the axis, in percent. `end`: where it ends. */
export function axisPercent(t: Pick<RoadmapTimeline, "from" | "to">, date: string, end = false): number {
  const total = daysBetween(t.from, t.to) + 1;
  return ((daysBetween(t.from, date) + (end ? 1 : 0)) / total) * 100;
}
