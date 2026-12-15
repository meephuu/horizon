// Project → Overview (design/project-overview.html, docs/SPEC.md → 5.3): the milestone with its horizon line,
// the Claude session (live or the last one), what to do next, and git (read-only, hidden outside a repo).
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, Check, ChevronDown, GitBranch, Terminal } from "lucide-react";
import { cn } from "@/lib/utils";
import { HorizonLine, ProgressLine, daysLeftText } from "@/components/horizon-line";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/menu";
import { addDays, shortAgo, shortDate, timeAgo, toISODate } from "@/lib/dates";
import * as api from "@/lib/projects/api";
import { refreshGit } from "@/lib/projects/refreshGit";
import { problemText, type Project } from "@/lib/projects/model";
import { claudeOnIt, finishForecast, nextUp, overviewMilestone, sessionCard, statusCounts } from "@/lib/projects/overview";
import { milestoneProgress, milestoneTimeline } from "@/lib/projects/summary";
import type { Commit } from "@/lib/projects/timeline";
import { findTaskRef, milestoneStatus, resolveTask, taskPriority, type Roadmap, type TaskEntry, type TaskStatus } from "@/lib/roadmap";
import { useNow } from "@/hooks/useNow";
import { useActivity } from "@/store/activity";
import { openClaude, taskPrompt } from "@/store/claude";
import { useProjectView, useRoadmapView } from "@/store/roadmapView";
import { TurnOnLogging } from "./TurnOnLogging";

const NEXT_COUNT = 3;
const COMMITS_SHOWN = 5;
const NEXT_ROW = "grid grid-cols-[minmax(0,1fr)_56px_64px_64px_96px] items-center gap-x-2";

const MILESTONE_WORD = { active: "Active milestone", planned: "Planned", done: "Done" } as const;
const PRIORITY_LABEL = { high: "High", medium: "Medium", low: "Low" } as const;
const PRIORITY_CLASS = { high: "text-ember", medium: "text-muted-foreground", low: "text-subtle" } as const;

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** "3h 05m", "38m" */
const hoursText = (ms: number) => {
  const min = Math.round(ms / 60_000);
  return min >= 60 ? `${Math.floor(min / 60)}h ${pad(min % 60)}m` : `${min}m`;
};
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
/** "Dec 22", with the year when it isn't this year's. */
const dateText = (iso: string, today: string) => (iso.slice(0, 4) === today.slice(0, 4) ? shortDate(iso) : `${shortDate(iso)}, ${iso.slice(0, 4)}`);

/** The round status mark from the Roadmap (.st). */
function StatusDot({ status }: { status: TaskStatus }) {
  const label = { todo: "Todo", in_progress: "In progress", done: "Done", cancelled: "Cancelled" }[status];
  return <span className={cn("st", status === "in_progress" && "prog", (status === "done" || status === "cancelled") && "done")} aria-label={label} />;
}

function CardLink({ children, onClick }: { children: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex flex-none items-center gap-1 text-2xs text-muted-foreground hover:text-foreground">
      {children}
      <ArrowRight className="size-3" strokeWidth={1.75} />
    </button>
  );
}

// ── Milestone ──────────────────────────────────────────────────────────────

function MilestonePicker({ roadmap, index, onPick }: { roadmap: Roadmap; index: number; onPick: (i: number) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex h-7 flex-none items-center gap-1 rounded-sm border border-border px-2.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          All milestones
          <ChevronDown className="size-3" strokeWidth={1.75} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Show on the Overview</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={String(index)} onValueChange={(v) => onPick(Number(v))}>
          {roadmap.milestones.map((m, i) => (
            <DropdownMenuRadioItem key={i} value={String(i)}>
              <span className="flex-1 truncate">{m.title}</span>
              <span className="tnum flex-none text-2xs text-subtle">
                {milestoneStatus(m) === "done" ? "Done" : `${milestoneProgress(m).percent}%`}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function MilestoneCard({ project, roadmap, index, today }: { project: Project; roadmap: Roadmap; index: number; today: string }) {
  const update = useRoadmapView((s) => s.update);
  const m = roadmap.milestones[index];
  if (!m) {
    return (
      <section className="card flex flex-col p-4 min-[1180px]:col-span-8">
        <h2 className="text-sm font-semibold">No milestones yet</h2>
        <p className="mt-1 text-xs text-muted-foreground">Add a milestone in the Roadmap tab to follow its progress here.</p>
        <div className="mt-auto pt-3">
          <CardLink onClick={() => update(project.path, () => ({ tab: "roadmap" }))}>Open roadmap</CardLink>
        </div>
      </section>
    );
  }
  const status = milestoneStatus(m);
  const progress = milestoneProgress(m);
  const counts = statusCounts(m);
  // A planned milestone with nothing done hasn't started: no line, pace or forecast yet (a sun at 0% read as "behind").
  const notStarted = status === "planned" && progress.done === 0;
  const timeline = notStarted ? null : milestoneTimeline(roadmap, m, project.meta.createdAt, today);
  const forecast = status !== "done" && timeline ? finishForecast(roadmap, m, project.meta.createdAt, today) : null;

  return (
    <section className="card flex flex-col p-4 min-[1180px]:col-span-8" aria-labelledby="ms-title">
      <div className="flex items-start justify-between gap-3">
        <h2 id="ms-title" className="min-w-0 truncate text-sm font-semibold">
          {m.title} <span className="font-normal text-subtle">· {MILESTONE_WORD[status]}</span>
        </h2>
        <div className="flex flex-none items-center gap-3">
          {m.due && (
            <span className="text-2xs text-muted-foreground">
              Due <span className="text-foreground">{dateText(m.due, today)}</span>
              {status !== "done" && timeline && ` · ${daysLeftText(timeline.daysLeft)}`}
            </span>
          )}
          <MilestonePicker roadmap={roadmap} index={index} onPick={(i) => update(project.path, () => ({ overviewMilestone: i }))} />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <span className="num">{progress.percent}%</span>
          <span className="text-2xs text-muted-foreground">
            <span className="tnum text-foreground">{progress.done}</span> of <span className="tnum">{progress.total}</span> tasks done
          </span>
        </div>
        <div className="flex items-center gap-4 text-2xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="st done" aria-hidden />
            Done <span className="tnum text-foreground">{counts.done}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="st prog" aria-hidden />
            In progress <span className="tnum text-foreground">{counts.inProgress}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="st" aria-hidden />
            Todo <span className="tnum text-foreground">{counts.todo}</span>
          </span>
        </div>
      </div>

      {notStarted ? (
        <div className="mt-auto pt-3">
          <div className="h-px bg-border-strong" aria-hidden />
          <p className="mt-2 text-2xs text-subtle">
            Not started yet
            {m.start && m.start > today ? ` · starts ${dateText(m.start, today)}` : ""}
            {progress.total > 0 && ` · ${progress.total} task${progress.total === 1 ? "" : "s"} planned`}
          </p>
        </div>
      ) : timeline ? (
        <HorizonLine
          t={timeline}
          percentDone={progress.percent}
          note={forecast ? `at this rate you finish around ${dateText(forecast, today)}` : undefined}
          className="mt-auto pt-3"
        />
      ) : (
        <ProgressLine percent={progress.percent} />
      )}
    </section>
  );
}

// ── Claude session ─────────────────────────────────────────────────────────

function SessionCard({ project, now, openTask }: { project: Project; now: number; openTask: (task: { id?: string; title: string }) => void }) {
  const events = useActivity((s) => s.logs[project.path]);
  const update = useRoadmapView((s) => s.update);
  const card = useMemo(() => (events ? sessionCard(events, now) : null), [events, now]);
  const today = toISODate(new Date(now));

  const toActivity = () => update(project.path, () => ({ tab: "activity" }));
  let body;
  if (events === undefined) body = <p className="mt-3 text-xs text-subtle">Reading the log…</p>;
  else if (!card)
    body = (
      project.meta.claude.hooks ? (
        <p className="mt-3 text-xs text-muted-foreground">No Claude sessions logged yet. They show here once you work with Claude in this project.</p>
      ) : (
        <div className="mt-3 flex items-start gap-3 rounded-sm bg-muted px-2.5 py-2 text-xs text-muted-foreground">
          <span className="flex-1">Claude's sessions aren't logged here, so Claude's roadmap changes show as yours.</span>
          <TurnOnLogging project={project} />
        </div>
      )
    );
  else {
    const { session, completed } = card;
    const ref = session.focusTask && findTaskRef(project.roadmap, session.focusTask);
    const focus = ref && project.roadmap ? resolveTask(project.roadmap, ref)?.task : undefined;
    const day = toISODate(new Date(session.start));
    const dayWord = day === today ? "Today" : day === addDays(today, -1) ? "Yesterday" : shortDate(day);
    body = (
      <>
        <p className="mt-0.5 text-2xs text-subtle">
          {session.live ? `Started ${clock(session.start)} · ${timeAgo(session.start, now)}` : `${dayWord} · ${clock(session.start)} – ${clock(session.end)}`}
        </p>
        {session.focusTask ? (
          <button
            type="button"
            disabled={!ref}
            onClick={() => session.focusTask && openTask(session.focusTask)}
            className="mt-3 flex items-center gap-2.5 rounded-sm bg-muted px-2.5 py-2 text-left enabled:hover:bg-border"
          >
            {focus ? <StatusDot status={focus.status} /> : <span className="st" aria-hidden />}
            <span className="flex-1 truncate">{focus?.title ?? session.focusTask.title}</span>
            <span className={cn("flex-none text-2xs", session.live ? "text-ember" : "text-subtle")}>{session.live ? "working on" : "worked on"}</span>
          </button>
        ) : (
          <p className="mt-3 rounded-sm bg-muted px-2.5 py-2 text-xs text-subtle">No roadmap task in this session.</p>
        )}
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          {(
            [
              ["Time", hoursText(session.end - session.start)],
              ["Tasks done", completed],
              ["Files", session.files.length],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-sm border border-border py-2">
              <dt className="text-2xs text-subtle">{label}</dt>
              <dd className="tnum mt-0.5 font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </>
    );
  }

  return (
    <section className="card flex flex-col p-4 min-[1180px]:col-span-4" aria-labelledby="session-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="session-title" className="text-sm font-semibold">
          {card && !card.session.live ? "Last Claude session" : "Claude session"}
        </h2>
        {card?.session.live && (
          <span className="flex items-center gap-1.5 rounded-full border border-border px-2 py-0.5 text-2xs text-muted-foreground">
            <span className="live" aria-hidden />
            Live now
          </span>
        )}
      </div>
      {body}
      <div className="mt-auto pt-3">
        <CardLink onClick={toActivity}>{card ? "See it in Activity" : "Open Activity"}</CardLink>
      </div>
    </section>
  );
}

// ── Next up ────────────────────────────────────────────────────────────────

function NextRow({ entry, onIt, onOpen, onWork }: { entry: TaskEntry; onIt: boolean; onOpen: () => void; onWork: () => void }) {
  const { task } = entry;
  const subtasks = task.body.filter((b) => b.kind === "subtask");
  const priority = taskPriority(task);
  return (
    <li className={cn(NEXT_ROW, "cursor-pointer rounded-sm bg-muted px-2.5 py-2 hover:bg-border")} onClick={onOpen}>
      {/* The row opens the drawer; this button gives it a keyboard stop (its click bubbles to the row). */}
      <button type="button" className="flex min-w-0 items-center gap-2.5 text-left">
        <StatusDot status={task.status} />
        <span className="truncate">{task.title}</span>
      </button>
      <span className={cn("tnum text-2xs", subtasks.length ? "text-muted-foreground" : "text-subtle")}>
        {subtasks.length ? `${subtasks.filter((s) => s.done).length}/${subtasks.length}` : "—"}
      </span>
      <span className={cn("text-2xs", PRIORITY_CLASS[priority])}>{PRIORITY_LABEL[priority]}</span>
      <span className={cn("font-mono text-2xs", task.due ? "text-muted-foreground" : "text-subtle")}>{task.due ? shortDate(task.due) : "—"}</span>
      <span className="flex justify-end">
        {onIt ? (
          <span className="flex items-center gap-1 text-2xs text-ember">
            <Terminal className="size-3" strokeWidth={1.75} />
            Claude on it
          </span>
        ) : (
          <button
            type="button"
            disabled={!task.id}
            title={task.id ? "Open Claude for this project and copy this task's prompt" : "This task needs an ID first: open it once in the drawer"}
            onClick={(e) => {
              e.stopPropagation();
              onWork();
            }}
            className="inline-flex h-6 items-center gap-1 rounded-xs border border-border-strong px-2 text-2xs text-muted-foreground enabled:hover:bg-card enabled:hover:text-foreground disabled:opacity-50"
          >
            <Terminal className="size-3" strokeWidth={1.75} />
            Work on it
          </button>
        )}
      </span>
    </li>
  );
}

function NextUpCard({ project, roadmap, index, now, wide }: { project: Project; roadmap: Roadmap; index: number; now: number; wide: boolean }) {
  const events = useActivity((s) => s.logs[project.path]);
  const update = useRoadmapView((s) => s.update);
  const openDrawer = useRoadmapView((s) => s.openDrawer);
  /** After "Work on it": the prompt is on the clipboard, or why Claude didn't open. */
  const [opened, setOpened] = useState<{ title: string; error: string | null } | null>(null);
  const onIt = useMemo(() => claudeOnIt(events ?? [], now), [events, now]);

  useEffect(() => {
    if (!opened) return;
    const t = window.setTimeout(() => setOpened(null), opened.error ? 10000 : 6000);
    return () => window.clearTimeout(t);
  }, [opened]);

  const m = roadmap.milestones[index];
  const { shown, more } = m ? nextUp(roadmap, index, NEXT_COUNT) : { shown: [], more: 0 };
  const total = m ? milestoneProgress(m).total : 0;

  return (
    <section className={cn("card flex flex-col p-4", wide ? "min-[1180px]:col-span-12" : "min-[1180px]:col-span-8")} aria-labelledby="next-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="next-title" className="text-sm font-semibold">
            Next up
          </h2>
          <p className="mt-0.5 text-2xs text-subtle">In progress first, then by priority, then by due date</p>
        </div>
        <CardLink onClick={() => update(project.path, () => ({ tab: "roadmap" }))}>Open roadmap</CardLink>
      </div>

      {shown.length ? (
        <>
          <div className={cn(NEXT_ROW, "mt-3 px-2.5 pb-1.5 text-2xs text-subtle")}>
            <span>Task</span>
            <span>Subtasks</span>
            <span>Priority</span>
            <span>Due</span>
            <span />
          </div>
          <ul className="space-y-1.5">
            {shown.map((entry) => (
              <NextRow
                key={`${entry.ref.milestone}:${entry.ref.item}`}
                entry={entry}
                onIt={onIt(entry.task)}
                onOpen={() => openDrawer(project.path, entry.ref)}
                onWork={async () => {
                  const { id, title } = entry.task;
                  setOpened({ title, error: await openClaude(project.path, taskPrompt({ id: id!, title, milestone: m?.title })) });
                }}
              />
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-3 rounded-sm bg-muted px-3 py-4 text-center text-xs text-subtle">
          {!m ? "No milestones yet." : total ? "Every task in this milestone is done." : "No tasks in this milestone yet."}
        </p>
      )}

      {opened && (
        <p role="status" className="mt-3 flex items-start gap-1.5 text-2xs leading-4 text-muted-foreground">
          {opened.error ? (
            <>
              <AlertTriangle className="mt-px size-3 flex-none text-ember" strokeWidth={2} />
              {opened.error}
            </>
          ) : (
            <>
              <Check className="mt-px size-3 flex-none text-gold" strokeWidth={2} />
              Prompt for “{opened.title}” copied. Paste it into Claude with Ctrl+V when you're ready.
            </>
          )}
        </p>
      )}
      {more > 0 && m && (
        <p className="mt-auto pt-3 text-2xs text-subtle">
          {more} more to do in {m.title}
        </p>
      )}
    </section>
  );
}

// ── Git ────────────────────────────────────────────────────────────────────

interface GitInfo {
  status: api.GitStatus;
  commits: Commit[];
}

/** Status and the last commits, refreshed every 30 s and when the window gets focus. Read-only. */
function useGit(path: string): GitInfo | null {
  const [info, setInfo] = useState<GitInfo | null>(null);
  useEffect(() => {
    setInfo(null);
    if (!api.isTauri()) {
      setInfo({ status: { isRepo: false, branch: null, upstream: null, ahead: 0, behind: 0, changes: 0 }, commits: [] });
      return;
    }
    return refreshGit(
      async () => {
        const status = await api.gitStatus(path);
        const commits = status.isRepo ? (await api.gitLog(path, null, COMMITS_SHOWN)).commits : [];
        return { status, commits };
      },
      setInfo,
      (e) => console.warn(`Couldn't read git for ${path}:`, e),
    );
  }, [path]);
  return info;
}

function GitCard({ git, now }: { git: GitInfo | null; now: number }) {
  if (!git) {
    return (
      <section className="card p-4 min-[1180px]:col-span-4" aria-label="Git">
        <h2 className="text-sm font-semibold">Git</h2>
        <p className="mt-1 text-2xs text-subtle">Reading git…</p>
      </section>
    );
  }
  const { status, commits } = git;
  const parts = [
    status.changes ? (
      <span key="c" className="text-gold">
        {plural(status.changes, "uncommitted change")}
      </span>
    ) : (
      "No uncommitted changes"
    ),
  ];
  if (status.ahead) parts.push(`${plural(status.ahead, "commit")} not pushed`);
  if (status.behind) parts.push(`${status.behind} to pull`);
  if (status.branch && !status.upstream && commits.length) parts.push("not pushed anywhere yet");

  return (
    <section className="card flex flex-col p-4 min-[1180px]:col-span-4" aria-labelledby="git-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="git-title" className="text-sm font-semibold">
          Git
        </h2>
        <span
          className="inline-flex max-w-[60%] items-center gap-1 rounded-full border border-border px-2 py-0.5 font-mono text-2xs text-muted-foreground"
          title={status.upstream ? `Tracks ${status.upstream}` : undefined}
        >
          <GitBranch className="size-3 flex-none" strokeWidth={1.75} />
          <span className="truncate">{status.branch ?? "detached HEAD"}</span>
        </span>
      </div>
      <p className="mt-0.5 text-2xs text-subtle">
        {parts.map((p, i) => (
          <span key={i}>
            {i > 0 && " · "}
            {p}
          </span>
        ))}
      </p>

      <p className="mt-3 text-2xs text-subtle">Last commits</p>
      {commits.length ? (
        <ul className="mt-1 divide-y divide-border">
          {commits.map((c) => (
            <li key={c.hash} className="flex items-center gap-2.5 py-1.5" title={`${c.hash}\n${c.author}`}>
              <span className="font-mono text-2xs text-subtle">{c.short}</span>
              <span className="flex-1 truncate">{c.subject}</span>
              <span className="flex-none text-2xs text-subtle">{shortAgo(c.time, now)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">No commits yet.</p>
      )}
    </section>
  );
}

// ── Tab ────────────────────────────────────────────────────────────────────

export function OverviewTab({ project }: { project: Project }) {
  const now = useNow().getTime();
  const today = toISODate(new Date(now));
  const view = useProjectView(project.path);
  const openDrawer = useRoadmapView((s) => s.openDrawer);
  const git = useGit(project.path);
  const roadmap = project.roadmap;
  const index = roadmap ? overviewMilestone(roadmap, view.overviewMilestone) : -1;
  const showGit = git === null || git.status.isRepo;

  const openTask = (task: { id?: string; title: string }) => {
    const ref = findTaskRef(roadmap, task);
    if (ref) openDrawer(project.path, ref);
  };

  return (
    <div className="max-w-[1640px] space-y-3 px-6 pt-4 pb-10">
      <div className="grid grid-cols-1 gap-3 min-[1180px]:grid-cols-12">
        {roadmap ? (
          <MilestoneCard project={project} roadmap={roadmap} index={index} today={today} />
        ) : (
          <section role="alert" className="card flex gap-3 p-4 min-[1180px]:col-span-8">
            <AlertTriangle className="mt-0.5 size-4 flex-none text-ember" strokeWidth={1.75} />
            <div>
              <p className="text-sm font-semibold">This project needs attention</p>
              <p className="mt-1 text-xs text-muted-foreground">{project.problem && problemText(project.problem)}</p>
            </div>
          </section>
        )}
        <SessionCard project={project} now={now} openTask={openTask} />
      </div>
      {(roadmap || showGit) && (
        <div className="grid grid-cols-1 gap-3 min-[1180px]:grid-cols-12">
          {roadmap && <NextUpCard project={project} roadmap={roadmap} index={index} now={now} wide={!showGit} />}
          {showGit && <GitCard git={git} now={now} />}
        </div>
      )}
    </div>
  );
}
