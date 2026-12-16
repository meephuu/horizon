// Project → Activity (design/project-activity.html): a timeline of Claude sessions, task changes and git commits,
// grouped by day, with this week's numbers beside it. Reads log.jsonl (store/activity.ts) and `git log` (git.rs).
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Check,
  ChevronRight,
  ChevronsUpDown,
  CircleCheck,
  CircleSlash,
  Flag,
  GitCommitHorizontal,
  History,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Terminal,
  Trash2,
  Webhook,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { shortDate, toISODate, addDays } from "@/lib/dates";
import { durationText } from "@/lib/projects/activity";
import * as api from "@/lib/projects/api";
import { refreshGit } from "@/lib/projects/refreshGit";
import type { Project } from "@/lib/projects/model";
import {
  liveSessionRow,
  rangeStart,
  timeline,
  weekStats,
  type Commit,
  type LineIcon,
  type SessionRow,
  type TaskLine,
  type TimelineFilter,
} from "@/lib/projects/timeline";
import { findTaskRef } from "@/lib/roadmap";
import { useNow } from "@/hooks/useNow";
import { useActivity } from "@/store/activity";
import { useRoadmapView } from "@/store/roadmapView";
import { TurnOnLogging } from "./TurnOnLogging";

/** Days shown at first, and added by "Load older activity". */
export const PAGE_DAYS = 14;
/** Files listed per session before "+ N more files". */
const FILES_SHOWN = 6;
const ROW = "grid grid-cols-[92px_16px_minmax(0,1fr)_auto] items-center gap-x-2.5";
const DIFF_ADD = "text-[#8FBF8A]";
const DIFF_DEL = "text-[#D27A7A]";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const pad = (n: number) => String(n).padStart(2, "0");
const clock = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** "3h 05m", "38m", "0m" */
const hoursText = (ms: number) => {
  const min = Math.round(ms / 60_000);
  return min >= 60 ? `${Math.floor(min / 60)}h ${pad(min % 60)}m` : `${min}m`;
};
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function dayHeading(day: string, today: string): ReactNode {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const long = `${WEEKDAYS[date.getDay()]}, ${shortDate(day)}${y !== Number(today.slice(0, 4)) ? `, ${y}` : ""}`;
  const name = day === today ? "Today" : day === addDays(today, -1) ? "Yesterday" : null;
  return name ? (
    <>
      {name} <span className="font-normal text-subtle">· {long}</span>
    </>
  ) : (
    long
  );
}

const LINE_ICON: Record<LineIcon, LucideIcon> = {
  ticked: Check,
  started: Play,
  completed: CircleCheck,
  reopened: RotateCcw,
  cancelled: CircleSlash,
  added: Plus,
  deleted: Trash2,
  edited: Pencil,
  milestone: Flag,
};

/** The small status mark used inside a session's task list (as in the mockup). */
function LineMark({ icon }: { icon: LineIcon }) {
  if (icon === "ticked") return <span className="sub-box on" aria-hidden />;
  if (icon === "completed") return <span className="st done !size-[13px]" aria-hidden />;
  if (icon === "started") return <span className="st prog !size-[13px]" aria-hidden />;
  const Icon = LINE_ICON[icon];
  return <Icon className="size-[13px] flex-none text-muted-foreground" strokeWidth={1.75} />;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "completed Parser to v0.1" with the subject brighter. `who` is put in front when given. */
function LineText({ line, who }: { line: TaskLine; who?: boolean }) {
  const claude = line.source === "claude";
  return (
    <span className="truncate">
      {who && <span className={claude ? "text-ember" : undefined}>{claude ? "Claude" : "You"} </span>}
      {who ? line.verb : capital(line.verb)}{" "}
      <span className={cn("text-foreground", line.struck && "text-muted-foreground line-through decoration-subtle")}>{line.subject}</span>
      {line.after && <span className="text-subtle"> {line.after}</span>}
    </span>
  );
}

function SessionDetails({ session, openTask }: { session: SessionRow; openTask: (line: TaskLine) => void }) {
  const [allFiles, setAllFiles] = useState(false);
  const files = allFiles ? session.files : session.files.slice(0, FILES_SHOWN);
  return (
    <div className="grid grid-cols-1 gap-4 px-2.5 pt-1 pb-3 md:grid-cols-2 min-[900px]:pl-[128px]">
      <div className="min-w-0">
        <p className="text-2xs text-subtle">Tasks</p>
        {session.tasks.length ? (
          <ul className="mt-1.5 space-y-0.5 text-xs">
            {session.tasks.map((line, i) => (
              <li key={i}>
                <button
                  type="button"
                  disabled={!line.task}
                  onClick={() => openTask(line)}
                  className="flex w-full items-center gap-2 rounded-xs px-1 py-1 text-left text-muted-foreground enabled:hover:bg-card"
                >
                  <LineMark icon={line.icon} />
                  <span className="flex min-w-0 flex-1">
                    <LineText line={line} />
                  </span>
                  <span className="font-mono text-2xs text-subtle">{clock(line.t)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-xs text-subtle">No task changes.</p>
        )}
      </div>
      <div className="min-w-0">
        <p className="text-2xs text-subtle">Files changed</p>
        {session.files.length ? (
          <ul className="mt-1.5 space-y-0.5 font-mono text-2xs">
            {files.map((f) => (
              <li key={f.path} className="flex items-center gap-2 px-1 py-0.5" title={`${f.path} · edited ${plural(f.edits, "time")}`}>
                <span className="flex-1 truncate text-muted-foreground">{f.path}</span>
                {f.added === undefined ? (
                  <span className="tnum text-subtle">{f.edits}×</span>
                ) : (
                  <>
                    <span className={cn("tnum", DIFF_ADD)}>{f.added ? `+${f.added}` : ""}</span>
                    <span className={cn("tnum w-8 text-right", DIFF_DEL)}>{f.removed ? `−${f.removed}` : ""}</span>
                  </>
                )}
              </li>
            ))}
            {session.files.length > FILES_SHOWN && (
              <li>
                <button type="button" className="rounded-xs px-1 py-0.5 text-subtle hover:text-foreground" onClick={() => setAllFiles(!allFiles)}>
                  {allFiles ? "Show fewer" : `+ ${plural(session.files.length - FILES_SHOWN, "more file")}`}
                </button>
              </li>
            )}
          </ul>
        ) : (
          <p className="mt-1.5 text-xs text-subtle">No files edited (or edited without the Edit tools).</p>
        )}
      </div>
    </div>
  );
}

/** `tag`: which project the row is from, on the Activity page. */
export function SessionItem({
  session,
  open,
  onToggle,
  openTask,
  tag,
}: {
  session: SessionRow;
  open: boolean;
  onToggle: () => void;
  openTask: (line: TaskLine) => void;
  tag?: ReactNode;
}) {
  return (
    <li className="rounded-sm bg-muted">
      <button type="button" aria-expanded={open} onClick={onToggle} className={cn(ROW, "w-full rounded-sm px-2.5 py-2 text-left hover:bg-border")}>
        <span className="font-mono text-2xs text-subtle">
          {clock(session.start)} – {session.live ? "now" : clock(session.end)}
        </span>
        <Terminal className="size-4 text-ember" strokeWidth={1.75} />
        <span className="flex min-w-0 items-center gap-2">
          {tag}
          <span className="flex-none text-ember">Claude session</span>
          {session.live && (
            <span className="flex flex-none items-center gap-1.5 rounded-full border border-border-strong px-1.5 text-2xs text-muted-foreground">
              <span className="live" aria-hidden />
              Live
            </span>
          )}
          {session.focus && <span className="truncate text-muted-foreground">· {session.focus}</span>}
        </span>
        <span className="flex items-center gap-3 text-2xs text-muted-foreground">
          <span className="tnum">{durationText(session.end - session.start)}</span>
          <span>{plural(session.taskCount, "task")}</span>
          <span>{plural(session.files.length, "file")}</span>
          <ChevronRight className={cn("size-3.5 text-subtle transition-transform", open && "rotate-90")} strokeWidth={1.75} />
        </span>
      </button>
      {open && <SessionDetails session={session} openTask={openTask} />}
    </li>
  );
}

export function EventItem({ line, onOpen, tag }: { line: TaskLine; onOpen: () => void; tag?: ReactNode }) {
  const Icon = LINE_ICON[line.icon];
  return (
    <li>
      <button type="button" disabled={!line.task} onClick={onOpen} className={cn(ROW, "w-full rounded-sm bg-muted px-2.5 py-2 text-left enabled:hover:bg-border")}>
        <span className="font-mono text-2xs text-subtle">{clock(line.t)}</span>
        <Icon className="size-4 text-muted-foreground" strokeWidth={1.75} />
        <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
          {tag}
          <LineText line={line} who />
        </span>
        <span className={cn("text-2xs", line.source === "claude" ? "text-ember" : "text-subtle")}>{line.source === "claude" ? "Claude" : "You"}</span>
      </button>
    </li>
  );
}

export function CommitItem({ commit, branch, tag }: { commit: Commit; branch: string | null; tag?: ReactNode }) {
  return (
    <li className={cn(ROW, "rounded-sm bg-muted px-2.5 py-2")} title={`${commit.hash}\n${commit.author}`}>
      <span className="font-mono text-2xs text-subtle">{clock(commit.time)}</span>
      <GitCommitHorizontal className="size-4 text-muted-foreground" strokeWidth={1.75} />
      <span className="flex min-w-0 items-center gap-2">
        {tag}
        <span className="truncate">
          Commit <span className="font-mono text-xs text-subtle">{commit.short}</span> {commit.subject}
        </span>
      </span>
      <span className="text-2xs text-subtle">
        {branch ? `${branch} · ` : ""}
        {plural(commit.files, "file")}
      </span>
    </li>
  );
}

/**
 * Commits since the start of the range (with files / lines), and whether there are older ones, refreshed every
 * 30 s and when the window gets focus.
 */
function useGitLog(path: string, since: number) {
  const [log, setLog] = useState<api.GitLog | null>(null);
  useEffect(() => {
    // Another project's commits must not stay up while this one's are read.
    setLog(null);
    if (!api.isTauri()) return;
    return refreshGit(
      () => api.gitLog(path, since, 500, true),
      setLog,
      (e) => console.warn(`Couldn't read git for ${path}:`, e),
    );
  }, [path, since]);
  return log;
}

export const FILTERS: [TimelineFilter, string][] = [
  ["all", "All"],
  ["claude", "Claude"],
  ["user", "You"],
  ["git", "Git"],
];

function WeekCard({ project, now }: { project: Project; now: number }) {
  const events = useActivity((s) => s.logs[project.path]);
  // `now` moves once a minute (useNow), so this recounts at most that often.
  const w = useMemo(() => weekStats(events ?? [], now), [events, now]);
  const doneTotal = w.done.claude + w.done.user;
  const maxMin = Math.max(...w.perDay, 1);
  const todayIndex = (new Date(now).getDay() + 6) % 7;
  const weekEnd = addDays(toISODate(new Date(w.start)), 6);

  const stat = (label: string, value: ReactNode) => (
    <div className="rounded-sm border border-border p-2.5">
      <dt className="text-2xs text-subtle">{label}</dt>
      <dd className="tnum mt-0.5 text-lg leading-6 font-medium">{value}</dd>
    </div>
  );

  return (
    <section className="card p-4" aria-labelledby="week-title">
      <div className="flex items-center justify-between">
        <h2 id="week-title" className="text-sm font-semibold">
          This week
        </h2>
        <span className="font-mono text-2xs text-subtle">
          {shortDate(toISODate(new Date(w.start)))} – {shortDate(weekEnd)}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2">
        {stat("Claude time", hoursText(w.claudeMs))}
        {stat("Sessions", w.sessions)}
        {stat("Tasks done", doneTotal)}
        {stat("Files changed", w.files)}
      </dl>
      <div className="mt-3">
        <div className="flex h-1.5 overflow-hidden rounded-full bg-border-strong" role="img" aria-label={`Tasks done: ${w.done.claude} by Claude, ${w.done.user} by you`}>
          {doneTotal > 0 && (
            <>
              <span className="bg-ember" style={{ width: `${(w.done.claude / doneTotal) * 100}%` }} />
              <span style={{ width: `${(w.done.user / doneTotal) * 100}%`, background: "rgb(255 246 234 / 0.45)" }} />
            </>
          )}
        </div>
        <div className="mt-1.5 flex justify-between text-2xs text-muted-foreground">
          <span>
            <span className="text-ember">Claude</span> {plural(w.done.claude, "task")}
          </span>
          <span>You {plural(w.done.user, "task")}</span>
        </div>
      </div>
      <p className="mt-4 text-2xs text-subtle">Claude time per day</p>
      <div
        className="mt-2 grid h-16 grid-cols-7 items-end gap-1.5"
        role="img"
        aria-label={`Claude minutes per day: ${w.perDay.map((m, i) => `${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i]} ${m}`).join(", ")}`}
      >
        {w.perDay.map((min, i) => (
          <div key={i} className="flex h-full flex-col justify-end" title={`${hoursText(min * 60_000)}`}>
            {min > 0 ? (
              <span
                className={cn("mx-auto w-3 rounded-xs", i === todayIndex ? "bg-ember" : "bg-ember/70")}
                style={{ height: `${Math.max(6, (min / maxMin) * 100)}%` }}
              />
            ) : (
              <span className="mx-auto h-px w-3 bg-border-strong" />
            )}
          </div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1.5 text-center font-mono text-2xs text-subtle">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i} className={cn(i === todayIndex && "text-foreground")}>
            {d}
          </span>
        ))}
      </div>
    </section>
  );
}

function FilesCard({ project, now }: { project: Project; now: number }) {
  const events = useActivity((s) => s.logs[project.path]);
  const top = useMemo(() => weekStats(events ?? [], now).topFiles, [events, now]);
  const max = top[0]?.edits ?? 1;
  return (
    <section className="card p-4" aria-labelledby="files-title">
      <h2 id="files-title" className="text-sm font-semibold">
        Most changed files <span className="font-normal text-subtle">· this week</span>
      </h2>
      {top.length ? (
        <ul className="mt-3 space-y-2 font-mono text-2xs">
          {top.map((f) => (
            <li key={f.path}>
              <div className="flex items-center gap-2">
                <span className="flex-1 truncate text-muted-foreground" title={f.path}>
                  {f.path}
                </span>
                <span className="tnum text-subtle">{f.edits}×</span>
              </div>
              <div className="meter mt-1">
                <span style={{ width: `${(f.edits / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-subtle">No files changed by Claude this week.</p>
      )}
    </section>
  );
}

function LiveBanner({ session, now }: { session: SessionRow; now: number }) {
  return (
    <div className="card flex flex-wrap items-center gap-3 px-4 py-3">
      <span className="live" aria-hidden />
      <p className="min-w-0 flex-1 truncate">
        <span className="font-medium">Claude is working</span>
        {session.focus && (
          <>
            {" "}
            <span className="text-muted-foreground">on</span> {session.focus}
          </>
        )}
        <span className="text-subtle">
          {" "}
          · started {clock(session.start)} · {durationText(now - session.start)}
        </span>
      </p>
      <span className="text-2xs text-muted-foreground">
        <span className="tnum text-foreground">{session.taskCount}</span> {session.taskCount === 1 ? "task" : "tasks"} ·{" "}
        <span className="tnum text-foreground">{session.files.length}</span> {session.files.length === 1 ? "file" : "files"} changed so far
      </span>
    </div>
  );
}

export function ActivityTab({ project }: { project: Project }) {
  const now = useNow().getTime();
  const today = toISODate(new Date(now));
  const events = useActivity((s) => s.logs[project.path]);
  const [days, setDays] = useState(PAGE_DAYS);
  const [filter, setFilter] = useState<TimelineFilter>("all");
  /** Sessions unfolded by hand (by ID); `expandAll` unfolds every one. Live sessions start unfolded. */
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const [expandAll, setExpandAll] = useState(false);
  const since = rangeStart(now, days);
  const git = useGitLog(project.path, since);
  const openDrawer = useRoadmapView((s) => s.openDrawer);

  const list = useMemo(() => timeline(events ?? [], git?.commits ?? [], now, since, filter), [events, git, now, since, filter]);
  const live = useMemo(() => liveSessionRow(events ?? [], now), [events, now]);
  const hasOlder = (events?.some((e) => e.t < since) ?? false) || (git?.hasOlder ?? false);

  const openTask = (line: TaskLine) => {
    const ref = line.task && findTaskRef(project.roadmap, line.task);
    if (ref) openDrawer(project.path, ref);
  };
  const isOpen = (s: SessionRow) => toggled[s.id] ?? (expandAll || s.live);

  return (
    <div className="max-w-[1640px] space-y-3 px-6 pt-4 pb-10">
      {live && <LiveBanner session={live} now={now} />}
      <div className="grid grid-cols-1 items-start gap-3 min-[1180px]:grid-cols-12">
        <section className="card p-4 min-[1180px]:col-span-8" aria-labelledby="tl-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="tl-title" className="text-sm font-semibold">
              Timeline
            </h2>
            <div className="flex items-center gap-2">
              <div className="flex rounded-sm border border-border p-0.5 text-xs" role="tablist" aria-label="Source">
                {FILTERS.filter(([f]) => f !== "git" || git?.isRepo).map(([value, text]) => (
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

          {events === undefined ? (
            <p className="mt-4 text-xs text-subtle">Reading the log…</p>
          ) : list.length === 0 && git === null && api.isTauri() ? (
            // Counting the files in each commit can take a few seconds the first time in a big repo.
            <p className="mt-4 text-xs text-subtle">Reading git…</p>
          ) : list.length === 0 ? (
            <p className="mt-4 rounded-sm bg-muted px-3 py-6 text-center text-xs text-subtle">
              Nothing {filter === "git" ? "committed" : "logged"} in the last {days} days.
            </p>
          ) : (
            list.map((d) => (
              <div key={d.day}>
                <h3 className="mt-4 px-1 text-xs font-semibold first:mt-4">{dayHeading(d.day, today)}</h3>
                <ul className="mt-2 space-y-1.5">
                  {d.rows.map((row) =>
                    row.kind === "session" ? (
                      <SessionItem
                        key={`s-${row.id}`}
                        session={row}
                        open={isOpen(row)}
                        onToggle={() => setToggled({ ...toggled, [row.id]: !isOpen(row) })}
                        openTask={openTask}
                      />
                    ) : row.kind === "commit" ? (
                      <CommitItem key={`c-${row.commit.hash}`} commit={row.commit} branch={git?.branch ?? null} />
                    ) : (
                      <EventItem key={`e-${row.t}-${row.line.verb}-${row.line.subject}`} line={row.line} onOpen={() => openTask(row.line)} />
                    ),
                  )}
                </ul>
              </div>
            ))
          )}

          {events !== undefined && hasOlder && (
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

        <div className="space-y-3 min-[1180px]:sticky min-[1180px]:top-[100px] min-[1180px]:col-span-4">
          <WeekCard project={project} now={now} />
          <FilesCard project={project} now={now} />
          <div className="flex items-center gap-2.5 rounded-lg border border-border px-3 py-2.5 text-2xs text-subtle">
            <Webhook className="size-3.5 flex-none" strokeWidth={1.75} />
            {project.meta.claude.hooks ? (
              <span className="flex-1">
                Claude's sessions are logged · <span className="font-mono">.horizon/log.jsonl</span>
              </span>
            ) : (
              <>
                <span className="flex-1">Claude's sessions aren't logged here, so Claude's roadmap changes show as yours.</span>
                <TurnOnLogging project={project} />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
