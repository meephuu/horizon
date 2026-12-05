import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronRight, Ellipsis, Flag, Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { shortDate } from "@/lib/dates";
import { milestoneProgress } from "@/lib/projects/summary";
import {
  cleanTitle,
  defaultOpenMilestones,
  milestoneStatus,
  milestoneView,
  type MilestoneStatus,
  type Roadmap,
  type TaskFilters,
} from "@/lib/roadmap";
import { useProjectView, useRoadmapView } from "@/store/roadmapView";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/menu";
import type { RoadmapActions } from "./actions";
import { useDropZone, type Zone } from "./dnd";
import { EditableText, InlineAdd } from "./parts";
import { ROW_COLS, TaskRow } from "./TaskRow";

const STATUS_NAME: Record<MilestoneStatus, string> = { active: "Active", planned: "Planned", done: "Done" };

export function MilestoneGroup({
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
  const m = roadmap.milestones[index];
  const status = milestoneStatus(m);
  const view = useProjectView(path);
  const update = useRoadmapView((s) => s.update);
  const open = view.open[index] ?? defaultOpenMilestones(roadmap).has(index);
  const showDone = view.showDone[index] ?? false;
  const addSignal = view.addTask?.milestone === index ? view.addTask.n : undefined;
  const [renaming, setRenaming] = useState(false);
  const [dueOpen, setDueOpen] = useState(false);
  /** Rename and Due date move focus elsewhere, so the menu mustn't pull it back to its button when it closes. */
  const keepFocus = useRef(false);

  const { shown, folded, total } = milestoneView(roadmap, index, filters, today);
  const progress = milestoneProgress(m);
  const hasTasks = m.items.some((i) => i.kind === "task");
  const filtered = shown.length === 0 && folded.length === 0 && total > 0;
  const zone: Zone = { key: `ms:${index}`, milestone: index };
  const drop = useDropZone(zone, readOnly);

  // Holding a dragged task over a folded milestone unfolds it, so you can drop between its tasks.
  useEffect(() => {
    if (!drop.active || open) return;
    const t = window.setTimeout(() => update(path, (v) => ({ open: { ...v.open, [index]: true } })), 600);
    return () => window.clearTimeout(t);
  }, [drop.active, open, path, index, update]);

  return (
    <section
      ref={drop.ref}
      className={cn("card p-4 transition-colors duration-150", drop.active && "border-ember/60 bg-[#1a1719]")}
      aria-label={m.title}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          className="grid size-5 place-items-center rounded-xs text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label={open ? "Fold milestone" : "Unfold milestone"}
          aria-expanded={open}
          onClick={() => update(path, (v) => ({ open: { ...v.open, [index]: !open } }))}
        >
          <ChevronRight className={cn("size-4 transition-transform duration-150", open && "rotate-90")} strokeWidth={1.75} />
        </button>
        {status === "active" && <span className="ms-dot" title="Active milestone" />}
        <h2 className="flex min-w-0 flex-1 items-baseline gap-1 text-sm font-semibold">
          {renaming ? (
            <EditableText
              label="Milestone name"
              value={m.title}
              className="rounded-xs bg-muted px-1.5 font-semibold"
              autoFocus
              onCommit={(title) => {
                const clean = cleanTitle(title);
                if (clean) actions.updateMilestone(index, { title: clean });
              }}
              onBlurred={() => setRenaming(false)}
            />
          ) : (
            <span className="truncate">{m.title}</span>
          )}
          {!renaming && <span className="flex-none font-normal text-subtle">· {STATUS_NAME[status]}</span>}
        </h2>

        <div className="ml-auto flex flex-none items-center gap-4 text-2xs text-muted-foreground">
          <span className="flex items-center gap-2">
            <span className="meter w-24">
              <span style={{ width: `${progress.percent}%` }} />
            </span>
            <span className="tnum">
              {progress.done}/{progress.total}
            </span>
          </span>
          <Popover open={dueOpen} onOpenChange={setDueOpen}>
            <PopoverAnchor asChild>
              <span className="w-24 text-right font-mono">{m.due ? `Due ${shortDate(m.due)}` : "No due date"}</span>
            </PopoverAnchor>
            <PopoverContent align="end" className="w-56">
              <DueEditor
                value={m.due}
                onSave={(due) => {
                  actions.updateMilestone(index, { due });
                  setDueOpen(false);
                }}
              />
            </PopoverContent>
          </Popover>
          {!readOnly && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="grid size-6 place-items-center rounded-xs text-subtle hover:bg-muted hover:text-foreground data-[state=open]:bg-muted"
                  aria-label="Milestone menu"
                >
                  <Ellipsis className="size-3.5" strokeWidth={1.75} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-52"
                onCloseAutoFocus={(e) => {
                  if (keepFocus.current) e.preventDefault();
                  keepFocus.current = false;
                }}
              >
                <DropdownMenuItem
                  onSelect={() => {
                    keepFocus.current = true;
                    setRenaming(true);
                  }}
                >
                  <Pencil strokeWidth={1.75} />
                  Rename
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <Flag strokeWidth={1.75} />
                    Status
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup value={status} onValueChange={(v) => actions.setMilestoneStatus(index, v as MilestoneStatus)}>
                      {(["active", "planned", "done"] as const).map((s) => (
                        <DropdownMenuRadioItem key={s} value={s}>
                          {STATUS_NAME[s]}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuItem
                  onSelect={() => {
                    keepFocus.current = true;
                    setDueOpen(true);
                  }}
                >
                  <CalendarDays strokeWidth={1.75} />
                  Due date…
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  disabled={hasTasks}
                  className="data-[highlighted]:bg-crimson data-[highlighted]:text-core"
                  onSelect={() => actions.removeMilestone(index)}
                >
                  <Trash2 strokeWidth={1.75} />
                  {hasTasks ? "Delete (only when empty)" : "Delete milestone"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {open && (
        <>
          {shown.length > 0 && (
            <>
              <div className={cn("mt-3 grid gap-2 px-2.5 pb-1.5 text-2xs text-subtle", ROW_COLS)}>
                <span />
                <span>Task</span>
                <span>Subtasks</span>
                <span>Priority</span>
                <span>Due</span>
              </div>
              <ul className="space-y-1.5">
                {shown.map((e) => (
                  <TaskRow
                    key={e.ref.id ?? `@${e.ref.item}`}
                    path={path}
                    entry={e}
                    siblings={shown}
                    zone={zone}
                    actions={actions}
                    readOnly={readOnly}
                    today={today}
                  />
                ))}
              </ul>
            </>
          )}
          {shown.length === 0 && (
            <p className="mt-3 px-2.5 text-xs text-subtle">
              {filtered ? "No tasks match the filters." : total === 0 ? "No tasks yet." : "Everything here is done."}
            </p>
          )}

          {!readOnly && (
            <InlineAdd
              label={`Add task to ${m.title}…`}
              focusSignal={addSignal}
              className="mt-1.5 flex w-full items-center gap-2.5 rounded-sm border border-dashed border-border px-2.5 py-2 text-left text-sm text-subtle transition-colors duration-150 hover:border-border-strong hover:text-foreground"
              inputClassName="border-border-strong"
              onAdd={(title) => actions.addTask(index, title)}
            />
          )}

          {folded.length > 0 && (
            <>
              <button
                type="button"
                className="mt-3 flex items-center gap-2 text-2xs text-muted-foreground hover:text-foreground"
                aria-expanded={showDone}
                onClick={() => update(path, (v) => ({ showDone: { ...v.showDone, [index]: !showDone } }))}
              >
                <ChevronRight className={cn("size-3.5 transition-transform duration-150", showDone && "rotate-90")} strokeWidth={1.75} />
                {folded.length} done
              </button>
              {showDone && (
                <ul className="mt-1.5 space-y-1.5">
                  {folded.map((e) => (
                    <TaskRow
                      key={e.ref.id ?? `@${e.ref.item}`}
                      path={path}
                      entry={e}
                      siblings={folded}
                      zone={zone}
                      actions={actions}
                      readOnly={readOnly}
                      today={today}
                    />
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}

/** A date field with Save / Clear, for due dates. */
export function DueEditor({ value, onSave }: { value: string | undefined; onSave: (due: string | undefined) => void }) {
  const [draft, setDraft] = useState(value ?? "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(draft || undefined);
      }}
    >
      <label className="text-2xs text-subtle" htmlFor="due-editor">
        Due date
      </label>
      <input
        id="due-editor"
        type="date"
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        className="mt-1 h-8 w-full rounded-sm border border-border bg-background px-2 font-mono text-xs outline-none focus:border-border-strong"
      />
      <div className="mt-3 flex justify-end gap-2">
        {value && (
          <Button type="button" size="sm" variant="ghost" onClick={() => onSave(undefined)}>
            Clear
          </Button>
        )}
        <Button type="submit" size="sm">
          Save
        </Button>
      </div>
    </form>
  );
}
