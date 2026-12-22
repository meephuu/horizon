import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ChartNoAxesGantt, ChevronDown, Columns3, Flag, List, Plus, Redo2, Search, Terminal, Undo2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { todayISO } from "@/lib/dates";
import { focusMilestone } from "@/lib/projects/summary";
import type { Project } from "@/lib/projects/model";
import { DEFAULT_FILTERS, allTags, filtersActive, isReadOnly, taskEntries, type DueFilter, type Priority, type TaskFilters } from "@/lib/roadmap";
import { useEditor, useUndoState } from "@/store/editor";
import { useProjectView, useRoadmapView } from "@/store/roadmapView";
import { Button } from "@/components/ui/button";
import { useDraftRoadmap } from "@/components/DraftRoadmapDialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/menu";
import { roadmapActions } from "./actions";
import { AddMilestoneDialog } from "./AddMilestoneDialog";
import { BoardView } from "./BoardView";
import { TaskDnd } from "./dnd";
import { MilestoneGroup } from "./MilestoneGroup";
import { TimelineView } from "./TimelineView";
import { PRIORITY_LABEL } from "./parts";

const DUE_LABEL: Record<DueFilter, string> = { any: "Any", overdue: "Overdue", week: "This week", "has-due": "Has a due date" };

const filterButton =
  "inline-flex h-7 items-center gap-1 rounded-sm border border-border px-2.5 text-xs text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground data-[state=open]:bg-muted";

/** Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y, except while typing in a field (that keeps the field's own undo). */
function useUndoKeys(path: string, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || t.closest("input, textarea, select"))) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        useEditor.getState().undo(path);
      } else if ((k === "z" && e.shiftKey) || (k === "y" && !e.shiftKey)) {
        e.preventDefault();
        useEditor.getState().redo(path);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [path, enabled]);
}

function FlashNote({ path }: { path: string }) {
  const flash = useEditor((s) => (s.flash?.path === path ? s.flash : null));
  const [visible, setVisible] = useState<number | null>(null);
  useEffect(() => {
    if (!flash) return;
    setVisible(flash.id);
    const t = window.setTimeout(() => setVisible(null), 1600);
    return () => window.clearTimeout(t);
  }, [flash]);
  return (
    <span role="status" className="text-2xs text-subtle">
      {flash && visible === flash.id ? flash.text : ""}
    </span>
  );
}

export function RoadmapTab({ project }: { project: Project }) {
  const path = project.path;
  const roadmap = project.roadmap!;
  const readOnly = isReadOnly(roadmap);
  const view = useProjectView(path);
  const update = useRoadmapView((s) => s.update);
  const { canUndo, canRedo } = useUndoState(path);
  const [addMilestone, setAddMilestone] = useState(false);
  const actions = roadmapActions(path);
  const today = todayISO();
  const f = view.filters;
  const setFilters = (patch: Partial<TaskFilters>) => update(path, (v) => ({ filters: { ...v.filters, ...patch } }));
  const tags = allTags(roadmap);
  const noTasks = roadmap.milestones.every((_, i) => taskEntries(roadmap, i).length === 0);
  const errors = roadmap.issues.filter((i) => i.severity === "error");

  useUndoKeys(path, !readOnly);

  // N: new task (docs/SPEC.md → 8). Not while typing, and not while a drawer, menu or dialog is open.
  const canAddTask = !readOnly && roadmap.milestones.length > 0;
  useEffect(() => {
    if (!canAddTask) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyN" || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || t.closest("input, textarea, select"))) return;
      if (document.querySelector('[role="dialog"], [role="menu"], [role="alertdialog"]')) return;
      e.preventDefault();
      newTaskRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canAddTask]);

  const focus = focusMilestone(roadmap);
  const focusIndex = focus ? roadmap.milestones.indexOf(focus) : 0;
  const boardIndex =
    view.boardMilestone !== undefined && view.boardMilestone < roadmap.milestones.length ? view.boardMilestone : focusIndex;
  const boardMilestone = roadmap.milestones[boardIndex];

  /** "+ Task": the add field of the focus milestone (List) or of the Board's Todo column, opened and focused. */
  const newTask = () => {
    const index = view.mode === "board" ? boardIndex : focusIndex;
    // The Timeline has nowhere to type a task, so it goes back to the list.
    update(path, (v) => ({ mode: v.mode === "timeline" ? "list" : v.mode, open: { ...v.open, [index]: true }, addTask: { milestone: index, n: (v.addTask?.n ?? 0) + 1 } }));
  };

  const newTaskRef = useRef(newTask);
  newTaskRef.current = newTask;

  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);

  return (
    <div className="max-w-[1640px] px-6 pt-4 pb-10">
      {errors.length > 0 && (
        <section role="alert" className="card mb-3 flex gap-3 p-4">
          <AlertTriangle className="mt-0.5 size-4 flex-none text-ember" strokeWidth={1.75} />
          <div className="min-w-0">
            <p className="text-sm font-semibold">Can't read roadmap.md, so it's read-only</p>
            <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
              {errors.map((e, i) => (
                <li key={i}>
                  <span className="font-mono text-foreground">Line {e.line}</span> · {e.message}
                </li>
              ))}
            </ul>
            <p className="mt-1.5 text-xs text-subtle">
              Horizon won't change this file until it's fixed. Edit <span className="font-mono">.horizon/roadmap.md</span> in your editor, then
              come back to this window.
            </p>
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-sm border border-border p-0.5 text-xs" role="tablist" aria-label="View">
          {(
            [
              ["list", "List", List],
              ["board", "Board", Columns3],
              ["timeline", "Timeline", ChartNoAxesGantt],
            ] as const
          ).map(([mode, label, Icon]) => (
            <button
              key={mode}
              role="tab"
              aria-selected={view.mode === mode}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xs px-2 py-1",
                view.mode === mode ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => update(path, () => ({ mode }))}
            >
              <Icon className="size-3.5" strokeWidth={1.75} />
              {label}
            </button>
          ))}
        </div>

        {view.mode === "board" && boardMilestone && (
          <DropdownMenu>
            <DropdownMenuTrigger className={filterButton}>
              <span className="max-w-56 truncate">
                Milestone: <span className="text-foreground">{boardMilestone.title}</span>
              </span>
              <ChevronDown className="size-3" strokeWidth={1.75} />
            </DropdownMenuTrigger>
            <DropdownMenuContent className="max-h-72 overflow-y-auto">
              <DropdownMenuRadioGroup value={String(boardIndex)} onValueChange={(v) => update(path, () => ({ boardMilestone: Number(v) }))}>
                {roadmap.milestones.map((m, i) => (
                  <DropdownMenuRadioItem key={m.id ?? `@${i}`} value={String(i)}>
                    <span className="truncate">{m.title}</span>
                    {m.status === "active" && <span className="ms-dot ml-auto" title="Active milestone" />}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* The Timeline shows whole milestones, so there are no tasks to filter. */}
        {view.mode !== "timeline" && (
          <>
          <label className="flex h-7 items-center gap-1.5 rounded-sm border border-border px-2 text-xs text-subtle focus-within:border-border-strong">
            <Search className="size-3.5" strokeWidth={1.75} />
            <input
              className="w-40 bg-transparent text-foreground outline-none placeholder:text-subtle"
              placeholder="Search tasks"
              aria-label="Search tasks"
              value={f.search}
              onChange={(e) => setFilters({ search: e.target.value })}
              onKeyDown={(e) => e.key === "Escape" && setFilters({ search: "" })}
            />
          </label>

          <button
            type="button"
            aria-pressed={f.hideDone}
            className={cn(filterButton, f.hideDone && "border-border-strong bg-muted text-foreground")}
            onClick={() => setFilters({ hideDone: !f.hideDone })}
          >
            Hide done
          </button>
          <button
            type="button"
            aria-pressed={f.showCancelled}
            className={cn(filterButton, f.showCancelled && "border-border-strong bg-muted text-foreground")}
            onClick={() => setFilters({ showCancelled: !f.showCancelled })}
          >
            Show cancelled
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger className={filterButton}>
              <span>
                Priority
                {f.priorities.length > 0 && <span className="text-foreground">: {f.priorities.map((p) => PRIORITY_LABEL[p]).join(", ")}</span>}
              </span>
              <ChevronDown className="size-3" strokeWidth={1.75} />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {(["high", "medium", "low"] as Priority[]).map((p) => (
                <DropdownMenuCheckboxItem
                  key={p}
                  checked={f.priorities.includes(p)}
                  onCheckedChange={() => setFilters({ priorities: toggle(f.priorities, p) as Priority[] })}
                >
                  {PRIORITY_LABEL[p]}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger className={filterButton}>
              <span className="max-w-48 truncate">
                Tag
                {f.tags.length > 0 && <span className="text-foreground">: {f.tags.join(", ")}</span>}
              </span>
              <ChevronDown className="size-3" strokeWidth={1.75} />
            </DropdownMenuTrigger>
            <DropdownMenuContent className="max-h-72 overflow-y-auto">
              {tags.length === 0 && <DropdownMenuLabel>No tags yet</DropdownMenuLabel>}
              {tags.map((t) => (
                <DropdownMenuCheckboxItem key={t} checked={f.tags.includes(t)} onCheckedChange={() => setFilters({ tags: toggle(f.tags, t) })}>
                  {t}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger className={filterButton}>
              <span>
                Due
                {f.due !== "any" && <span className="text-foreground">: {DUE_LABEL[f.due]}</span>}
              </span>
              <ChevronDown className="size-3" strokeWidth={1.75} />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuRadioGroup value={f.due} onValueChange={(v) => setFilters({ due: v as DueFilter })}>
                {(Object.keys(DUE_LABEL) as DueFilter[]).map((d) => (
                  <DropdownMenuRadioItem key={d} value={d}>
                    {DUE_LABEL[d]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          {filtersActive(f) && (
            <button
              type="button"
              className="inline-flex h-7 items-center gap-1 rounded-sm px-2 text-xs text-subtle hover:bg-muted hover:text-foreground"
              onClick={() => setFilters({ ...DEFAULT_FILTERS, hideDone: f.hideDone, showCancelled: f.showCancelled })}
            >
              <X className="size-3" strokeWidth={1.75} />
              Clear
            </button>
          )}
          </>
        )}

        {!readOnly && (
          <div className="ml-auto flex items-center gap-2">
            <FlashNote path={path} />
            <div className="flex">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Undo"
                title="Undo (Ctrl+Z)"
                disabled={!canUndo}
                onClick={() => useEditor.getState().undo(path)}
              >
                <Undo2 className="size-4" strokeWidth={1.75} />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Redo"
                title="Redo (Ctrl+Shift+Z or Ctrl+Y)"
                disabled={!canRedo}
                onClick={() => useEditor.getState().redo(path)}
              >
                <Redo2 className="size-4" strokeWidth={1.75} />
              </Button>
            </div>
            <Button onClick={() => setAddMilestone(true)}>
              <Flag strokeWidth={1.75} />
              Milestone
            </Button>
            <Button onClick={newTask} disabled={roadmap.milestones.length === 0} title="New task (N)">
              <Plus strokeWidth={1.75} />
              Task
            </Button>
          </div>
        )}
      </div>

      {noTasks && !readOnly && (
        <section className="card mt-3 flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Let Claude draft it</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Claude reads the project, or a rough idea from you, and suggests milestones and tasks before it writes them.
            </p>
          </div>
          <Button onClick={() => useDraftRoadmap.getState().open(path)}>
            <Terminal strokeWidth={1.75} />
            Draft a roadmap
          </Button>
        </section>
      )}

      {roadmap.milestones.length === 0 ? (
        <section className="card mt-3 p-4">
          <p className="text-sm font-semibold">No milestones yet</p>
          <p className="mt-1 text-xs text-muted-foreground">Tasks live inside milestones (for example "v0.1"). Add one to start.</p>
          {!readOnly && (
            <Button className="mt-3" onClick={() => setAddMilestone(true)}>
              <Flag strokeWidth={1.75} />
              Add milestone
            </Button>
          )}
        </section>
      ) : view.mode === "timeline" ? (
        <TimelineView project={project} roadmap={roadmap} today={today} />
      ) : (
        <TaskDnd actions={actions}>
          {view.mode === "board" ? (
            <BoardView path={path} roadmap={roadmap} index={boardIndex} filters={f} actions={actions} readOnly={readOnly} today={today} />
          ) : (
            <div className="mt-3 space-y-3">
              {roadmap.milestones.map((m, i) => (
                <MilestoneGroup
                  key={m.id ?? `@${i}`}
                  path={path}
                  roadmap={roadmap}
                  index={i}
                  filters={f}
                  actions={actions}
                  readOnly={readOnly}
                  today={today}
                />
              ))}
            </div>
          )}
        </TaskDnd>
      )}

      <AddMilestoneDialog
        open={addMilestone}
        onOpenChange={setAddMilestone}
        hasActive={roadmap.milestones.some((m) => m.status === "active")}
        onAdd={(fields) => actions.addMilestone(fields)}
      />
    </div>
  );
}
