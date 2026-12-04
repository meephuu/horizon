import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { shortDate } from "@/lib/dates";
import { subtasks, taskPriority, type TaskEntry } from "@/lib/roadmap";
import { refKey, useProjectView, useRoadmapView } from "@/store/roadmapView";
import type { RoadmapActions } from "./actions";
import { Chip, InlineAdd, PRIORITY_CLASS, PRIORITY_LABEL, StatusDot, nextStatus } from "./parts";

/** Grid shared by the column header and every row: expand · task · subtasks · priority · due. */
export const ROW_COLS = "grid-cols-[16px_minmax(0,1fr)_56px_64px_64px]";

export function TaskRow({
  path,
  entry,
  actions,
  readOnly,
  today,
}: {
  path: string;
  entry: TaskEntry;
  actions: RoadmapActions;
  readOnly: boolean;
  today: string;
}) {
  const { task, ref } = entry;
  const key = refKey(ref);
  const expanded = useProjectView(path).expanded[key] ?? false;
  const update = useRoadmapView((s) => s.update);
  const openDrawer = useRoadmapView((s) => s.openDrawer);

  const subs = subtasks(task);
  const subsDone = subs.filter((s) => s.done).length;
  const closed = task.status === "done" || task.status === "cancelled";
  const overdue = !closed && task.due !== undefined && task.due < today;
  const priority = taskPriority(task);

  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        aria-label={`Open ${task.title}`}
        className={cn(
          "group grid min-h-10 cursor-pointer items-center gap-2 rounded-sm bg-muted px-2.5 py-2 transition-colors duration-150 hover:bg-[#1f1c21]",
          ROW_COLS,
          expanded && subs.length > 0 && "rounded-b-none",
        )}
        onClick={() => openDrawer(path, ref)}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            openDrawer(path, ref);
          }
        }}
      >
        <button
          type="button"
          className={cn("grid size-4 place-items-center rounded-xs text-subtle hover:text-foreground", !subs.length && "invisible")}
          aria-label={expanded ? "Hide subtasks" : "Show subtasks"}
          aria-expanded={expanded}
          onClick={(e) => {
            e.stopPropagation();
            update(path, (v) => ({ expanded: { ...v.expanded, [key]: !expanded } }));
          }}
        >
          <ChevronRight className={cn("size-3.5 transition-transform duration-150", expanded && "rotate-90")} strokeWidth={1.75} />
        </button>

        <span className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            disabled={readOnly}
            className="grid size-5 flex-none place-items-center rounded-full disabled:cursor-default"
            title={readOnly ? undefined : "Click: done · Shift+click: in progress"}
            aria-label={`Status: ${task.status.replace("_", " ")}. Click to mark done, Shift+click for in progress`}
            onClick={(e) => {
              e.stopPropagation();
              actions.updateTask(ref, { status: nextStatus(task.status, e.shiftKey) });
            }}
          >
            <StatusDot status={task.status} />
          </button>
          <span className={cn("truncate", closed && "text-muted-foreground line-through decoration-subtle")}>{task.title}</span>
          {task.tags.length > 0 && (
            <span className="flex flex-none gap-1">
              {task.tags.map((t) => (
                <Chip key={t}>{t}</Chip>
              ))}
            </span>
          )}
        </span>

        <span className="tnum text-2xs text-muted-foreground">{subs.length ? `${subsDone}/${subs.length}` : ""}</span>
        <span className={cn("text-2xs", PRIORITY_CLASS[priority])}>{closed ? "" : PRIORITY_LABEL[priority]}</span>
        <span className={cn("font-mono text-2xs", overdue ? "text-ember" : "text-muted-foreground")} title={overdue ? "Overdue" : undefined}>
          {!closed && task.due ? shortDate(task.due) : ""}
        </span>
      </div>

      {expanded && subs.length > 0 && (
        <ul className="space-y-px rounded-b-sm bg-muted pr-2.5 pb-1.5 pl-[50px]">
          {subs.map((s, i) => (
            <li key={i} className={cn("flex items-center gap-2.5 rounded-xs px-2 py-1 text-xs", s.done && "text-muted-foreground")}>
              <button
                type="button"
                disabled={readOnly}
                className="grid size-4 place-items-center disabled:cursor-default"
                aria-label={`${s.done ? "Untick" : "Tick"} ${s.title}`}
                onClick={() => actions.updateSubtask(ref, i, { done: !s.done })}
              >
                <span className={cn("sub-box", s.done && "on")} />
              </button>
              <span className={cn("flex-1 truncate", s.done && "line-through decoration-subtle")}>{s.title}</span>
            </li>
          ))}
          {!readOnly && (
            <li>
              <InlineAdd
                label="Add subtask"
                className="flex w-full items-center gap-2.5 rounded-xs px-2 py-1 text-xs text-subtle hover:text-foreground"
                icon={<span className="grid size-4 place-items-center">+</span>}
                onAdd={(title) => actions.addSubtask(ref, title)}
              />
            </li>
          )}
        </ul>
      )}
    </li>
  );
}
