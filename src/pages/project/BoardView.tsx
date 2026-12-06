// The Roadmap Board: one milestone's tasks in Todo / In progress / Done. Drag a card to another
// column to change its status, or up and down to change the order (the same order as the List
// and roadmap.md). Cancelled tasks sit in Done when Show cancelled is on.
import { ChevronRight, ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";
import { taskKey } from "@/lib/projects/changes";
import { useFlashing } from "@/store/live";
import { shortDate } from "@/lib/dates";
import { BOARD_COLUMNS, boardView, subtasks, taskPriority, type BoardColumn, type Roadmap, type TaskEntry, type TaskFilters } from "@/lib/roadmap";
import { useProjectView, useRoadmapView } from "@/store/roadmapView";
import type { RoadmapActions } from "./actions";
import { DropLine, handleMoveKeys, useDropZone, useTaskDrag, type Zone } from "./dnd";
import { Chip, InlineAdd, PRIORITY_CLASS, PRIORITY_LABEL, STATUS_LABEL, StatusDot, nextStatus } from "./parts";

export function BoardView({
  path,
  roadmap,
  index,
  filters,
  actions,
  readOnly,
  today,
}: {
  path: string;
  roadmap: Roadmap;
  index: number;
  filters: TaskFilters;
  actions: RoadmapActions;
  readOnly: boolean;
  today: string;
}) {
  const view = useProjectView(path);
  const columns = boardView(roadmap, index, filters, today);
  const zones = Object.fromEntries(
    BOARD_COLUMNS.map((c) => [c, { key: `col:${c}`, milestone: index, column: c, last: columns[c][columns[c].length - 1]?.ref } satisfies Zone]),
  ) as Record<BoardColumn, Zone>;
  const addSignal = view.addTask?.milestone === index ? view.addTask.n : undefined;
  const total = BOARD_COLUMNS.reduce((n, c) => n + columns[c].length, 0);

  return (
    <>
      {total === 0 && !readOnly && (
        <p className="mt-3 text-xs text-subtle">
          {roadmap.milestones[index].items.some((i) => i.kind === "task") ? "No tasks match the filters." : "No tasks in this milestone yet."}
        </p>
      )}
      <div className="mt-3 grid grid-cols-3 gap-3">
        {BOARD_COLUMNS.map((c, ci) => (
          <Column
            key={c}
            path={path}
            column={c}
            entries={columns[c]}
            zone={zones[c]}
            sideZones={{ left: zones[BOARD_COLUMNS[ci - 1]], right: zones[BOARD_COLUMNS[ci + 1]] }}
            foldable={c === "done" && filters.hideDone}
            folded={c === "done" && filters.hideDone && !(view.showDone[index] ?? false)}
            actions={actions}
            readOnly={readOnly}
            today={today}
            addSignal={c === "todo" ? addSignal : undefined}
          />
        ))}
      </div>
    </>
  );
}

function Column({
  path,
  column,
  entries,
  zone,
  sideZones,
  foldable,
  folded,
  actions,
  readOnly,
  today,
  addSignal,
}: {
  path: string;
  column: BoardColumn;
  entries: TaskEntry[];
  zone: Zone;
  sideZones: { left?: Zone; right?: Zone };
  foldable: boolean;
  folded: boolean;
  actions: RoadmapActions;
  readOnly: boolean;
  today: string;
  addSignal?: number;
}) {
  const drop = useDropZone(zone, readOnly);
  const update = useRoadmapView((s) => s.update);
  const toggleDone = () => update(path, (v) => ({ showDone: { ...v.showDone, [zone.milestone]: !(v.showDone[zone.milestone] ?? false) } }));

  return (
    <section
      ref={drop.ref}
      aria-label={STATUS_LABEL[column]}
      className={cn("card flex min-h-[420px] flex-col p-3 transition-colors duration-150", drop.active && "border-ember/60 bg-[#1a1719]")}
    >
      <div className="mb-2.5 flex h-6 items-center gap-2 px-1">
        <StatusDot status={column} />
        <h2 className="text-sm font-semibold">{STATUS_LABEL[column]}</h2>
        <span className="tnum text-sm text-subtle">{entries.length}</span>
        {foldable && !folded && entries.length > 0 && (
          <button
            type="button"
            className="ml-auto flex items-center gap-1 rounded-xs px-1 text-2xs text-muted-foreground hover:text-foreground"
            aria-expanded={!folded}
            onClick={toggleDone}
          >
            <ChevronRight className={cn("size-3.5 transition-transform duration-150", !folded && "rotate-90")} strokeWidth={1.75} />
            Fold
          </button>
        )}
      </div>

      {folded ? (
        entries.length > 0 && (
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-sm border border-dashed border-border px-2.5 py-2 text-left text-xs text-muted-foreground hover:border-border-strong hover:text-foreground"
            onClick={toggleDone}
          >
            <ChevronRight className="size-3.5" strokeWidth={1.75} />
            {entries.length} done
          </button>
        )
      ) : (
        <ul className="space-y-1.5">
          {entries.map((e) => (
            <BoardCard
              key={e.ref.id ?? `@${e.ref.item}`}
              path={path}
              entry={e}
              siblings={entries}
              zone={zone}
              sideZones={sideZones}
              actions={actions}
              readOnly={readOnly}
              today={today}
            />
          ))}
        </ul>
      )}
      {column === "done" && entries.length === 0 && !readOnly && <p className="px-1 text-xs text-subtle">Drop a card here to finish it.</p>}

      {!readOnly && column !== "done" && (
        <InlineAdd
          label="Add task…"
          focusSignal={addSignal}
          className="mt-1.5 flex w-full items-center gap-2.5 rounded-sm border border-dashed border-border px-2.5 py-2 text-left text-sm text-subtle transition-colors duration-150 hover:border-border-strong hover:text-foreground"
          inputClassName="border-border-strong"
          onAdd={(title) => actions.addTask(zone.milestone, title, column)}
        />
      )}
    </section>
  );
}

function BoardCard({
  path,
  entry,
  siblings,
  zone,
  sideZones,
  actions,
  readOnly,
  today,
}: {
  path: string;
  entry: TaskEntry;
  siblings: TaskEntry[];
  zone: Zone;
  sideZones: { left?: Zone; right?: Zone };
  actions: RoadmapActions;
  readOnly: boolean;
  today: string;
}) {
  const { task, ref } = entry;
  const openDrawer = useRoadmapView((s) => s.openDrawer);
  const drag = useTaskDrag(entry, zone, readOnly);
  // Claude just changed this task (live update): it briefly stands out.
  const flashing = useFlashing(path, taskKey(task));
  const subs = subtasks(task);
  const closed = task.status === "done" || task.status === "cancelled";
  const overdue = !closed && task.due !== undefined && task.due < today;
  const priority = taskPriority(task);

  return (
    <li ref={drag.ref} className="relative">
      <DropLine side={drag.side} />
      <div
        {...drag.handle}
        role="button"
        tabIndex={0}
        data-drag-key={drag.dragKey}
        aria-label={`Open ${task.title}`}
        aria-keyshortcuts={readOnly ? undefined : "Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight"}
        title={readOnly ? undefined : "Drag to move · Alt+arrow keys move it too"}
        className={cn(
          "cursor-pointer rounded-sm border border-border bg-muted p-2.5 transition-colors duration-150 hover:border-border-strong",
          drag.isDragging && "opacity-40",
          flashing && "claude-flash",
        )}
        onClick={() => openDrawer(path, ref)}
        onKeyDown={(e) => {
          if (!readOnly && handleMoveKeys(e, actions, entry, siblings, zone, sideZones)) return;
          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            openDrawer(path, ref);
          }
        }}
      >
        <div className="flex items-start gap-2">
          <button
            type="button"
            disabled={readOnly}
            className="-m-0.5 grid size-5 flex-none place-items-center rounded-full disabled:cursor-default"
            title={readOnly ? undefined : "Click: done · Shift+click: in progress"}
            aria-label={`Status: ${STATUS_LABEL[task.status]}. Click to mark done, Shift+click for in progress`}
            onClick={(e) => {
              e.stopPropagation();
              actions.updateTask(ref, { status: nextStatus(task.status, e.shiftKey) });
            }}
          >
            <StatusDot status={task.status} />
          </button>
          <p className={cn("min-w-0 flex-1 text-sm leading-5 break-words", closed && "text-muted-foreground line-through decoration-subtle")}>
            {task.title}
          </p>
        </div>
        {task.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1 pl-[26px]">
            {task.tags.map((t) => (
              <Chip key={t}>{t}</Chip>
            ))}
          </div>
        )}
        {(task.status === "cancelled" || !closed || subs.length > 0) && (
          <div className="mt-2 flex items-center gap-3 pl-[26px] text-2xs">
            {task.status === "cancelled" ? (
              <span className="text-subtle">Cancelled</span>
            ) : (
              !closed && (
                <>
                  <span className={PRIORITY_CLASS[priority]}>{PRIORITY_LABEL[priority]}</span>
                  {task.due && (
                    <span className={cn("font-mono", overdue ? "text-ember" : "text-muted-foreground")} title={overdue ? "Overdue" : undefined}>
                      {shortDate(task.due)}
                    </span>
                  )}
                </>
              )
            )}
            {subs.length > 0 && (
              <span className="flex items-center gap-1 text-muted-foreground">
                <ListChecks className="size-3" strokeWidth={1.75} />
                <span className="tnum">
                  {subs.filter((s) => s.done).length}/{subs.length}
                </span>
              </span>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
