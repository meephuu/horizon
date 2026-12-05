import { useEffect, useRef, useState } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { AlertTriangle, CalendarDays, Check, ChevronDown, Copy, Plus, Terminal, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { claudePrompt } from "@/lib/projects/prompt";
import { CLAUDE_APP_LABEL } from "@/lib/projects/model";
import { openClaude, useClaudeApp } from "@/store/claude";
import {
  cleanTag,
  cleanTitle,
  isReadOnly,
  resolveTask,
  subtasks,
  taskDescription,
  taskPriority,
  type Priority,
  type TaskStatus,
} from "@/lib/roadmap";
import { useProjects } from "@/store/projects";
import { refKey, useRoadmapView } from "@/store/roadmapView";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/menu";
import { roadmapActions } from "./actions";
import { SortableSubtasks, SubtaskGrip } from "./dnd";
import { ConfirmDialog, EditableText, InlineAdd, PRIORITY_CLASS, PRIORITY_LABEL, STATUS_LABEL, StatusDot } from "./parts";

const field = "inline-flex h-7 items-center gap-2 rounded-sm px-2 hover:bg-muted data-[state=open]:bg-muted disabled:pointer-events-none";

/** Leaves the focused field first, so its text is saved before the drawer goes away. */
function blurActive() {
  const el = document.activeElement;
  if (el instanceof HTMLElement) el.blur();
}

export function TaskDrawer() {
  const drawer = useRoadmapView((s) => s.drawer);
  const close = useRoadmapView((s) => s.closeDrawer);
  const project = useProjects((s) => (drawer ? s.projects.find((p) => p.path === drawer.path) : undefined));
  const roadmap = project?.roadmap ?? null;
  const found = drawer && roadmap ? resolveTask(roadmap, drawer.ref) : undefined;
  const readOnly = !roadmap || isReadOnly(roadmap);
  /** The row or card the drawer belongs to, to give focus back to when it closes. */
  const lastKey = useRef<string | null>(null);
  if (drawer) lastKey.current = refKey(drawer.ref);

  // The task is gone (deleted, or the file changed): close.
  useEffect(() => {
    if (drawer && roadmap && !found) close();
  }, [drawer, roadmap, found, close]);

  // A task without an {#id} gets one now, so edits can find it even if other tasks move.
  useEffect(() => {
    if (!drawer || drawer.ref.id || readOnly || !found) return;
    const { path, ref } = drawer;
    roadmapActions(path)
      .assignIds()
      .then(() => {
        const r = useProjects.getState().projects.find((p) => p.path === path)?.roadmap;
        const item = r?.milestones[ref.milestone]?.items[ref.item];
        const current = useRoadmapView.getState().drawer;
        if (item?.kind === "task" && item.id && current?.ref === ref) useRoadmapView.getState().openDrawer(path, { ...ref, id: item.id });
      });
  }, [drawer, readOnly, found]);

  const open = !!(drawer && found);
  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          blurActive();
          close();
        }
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-x-0 top-8 bottom-0 z-30 bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed top-8 right-0 bottom-0 z-40 flex w-[460px] max-w-full flex-col rounded-l-xl border-l border-border-strong bg-card outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-right data-[state=open]:duration-150"
          onEscapeKeyDown={() => blurActive()}
          onInteractOutside={() => blurActive()}
          onCloseAutoFocus={(e) => {
            // The drawer has no Dialog.Trigger, so Radix wouldn't know where focus came from.
            // Back to the task's row or card (if it's still shown), so the keyboard keeps its place.
            e.preventDefault();
            const key = lastKey.current;
            const row = key ? document.querySelector<HTMLElement>(`[data-drag-key="${window.CSS.escape(key)}"]`) : null;
            row?.focus({ preventScroll: true });
          }}
        >
          {drawer && found && project && (
            <DrawerBody key={refKey(drawer.ref)} path={drawer.path} found={found} readOnly={readOnly} milestones={roadmap!.milestones.map((m) => m.title)} drawerRef={drawer.ref} />
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function DrawerBody({
  path,
  found,
  readOnly,
  milestones,
  drawerRef,
}: {
  path: string;
  found: NonNullable<ReturnType<typeof resolveTask>>;
  readOnly: boolean;
  milestones: string[];
  drawerRef: Parameters<typeof resolveTask>[1];
}) {
  const { task, milestone, milestoneIndex } = found;
  const actions = roadmapActions(path);
  const ref = drawerRef;
  const subs = subtasks(task);
  const subsDone = subs.filter((s) => s.done).length;
  const priority = taskPriority(task);
  const key = refKey(ref);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copied, setCopied] = useState(false);
  /** After "Work on this in …": a short note that the prompt is on the clipboard, or why it didn't open. */
  const [opened, setOpened] = useState<{ error: string | null } | null>(null);
  const app = useClaudeApp();
  const [tagDraft, setTagDraft] = useState<string | null>(null);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(t);
  }, [copied]);

  useEffect(() => {
    if (!opened) return;
    const t = window.setTimeout(() => setOpened(null), opened.error ? 10000 : 6000);
    return () => window.clearTimeout(t);
  }, [opened]);

  const addTag = (raw: string) => {
    const tag = cleanTag(raw);
    if (tag && !task.tags.includes(tag)) actions.updateTask(ref, { tags: [...task.tags, tag] });
  };

  return (
    <>
      <div className="flex h-12 flex-none items-center justify-between border-b border-border px-4">
        <span className="flex min-w-0 items-center gap-2 font-mono text-2xs text-subtle">
          <span className="truncate">{milestone.title}</span>
          {task.id && (
            <>
              <span>·</span>
              <span>#{task.id}</span>
            </>
          )}
          {readOnly && <span className="rounded-xs border border-border px-1.5 font-sans">Read-only</span>}
        </span>
        <DialogPrimitive.Close className="grid size-7 place-items-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Close">
          <X className="size-4" strokeWidth={1.75} />
        </DialogPrimitive.Close>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-4">
        <DialogPrimitive.Title asChild>
          <div>
            <EditableText
              label="Task title"
              value={task.title}
              disabled={readOnly}
              className="rounded-xs text-[18px] leading-6 font-semibold tracking-[-0.01em] focus:bg-muted"
              onCommit={(title) => {
                const clean = cleanTitle(title);
                if (clean) actions.updateTask(ref, { title: clean });
              }}
            />
          </div>
        </DialogPrimitive.Title>

        <dl className="mt-4 grid grid-cols-[88px_minmax(0,1fr)] items-center gap-y-1.5 text-sm">
          <dt className="text-2xs text-subtle">Status</dt>
          <dd>
            <DropdownMenu>
              <DropdownMenuTrigger className={field} disabled={readOnly}>
                <StatusDot status={task.status} />
                {STATUS_LABEL[task.status]}
                {!readOnly && <ChevronDown className="size-3 text-subtle" strokeWidth={1.75} />}
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuRadioGroup value={task.status} onValueChange={(v) => actions.updateTask(ref, { status: v as TaskStatus })}>
                  {(Object.keys(STATUS_LABEL) as TaskStatus[]).map((s) => (
                    <DropdownMenuRadioItem key={s} value={s}>
                      <StatusDot status={s} />
                      {STATUS_LABEL[s]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </dd>

          <dt className="text-2xs text-subtle">Priority</dt>
          <dd>
            <DropdownMenu>
              <DropdownMenuTrigger className={field} disabled={readOnly}>
                <span className={PRIORITY_CLASS[priority]}>{PRIORITY_LABEL[priority]}</span>
                {!readOnly && <ChevronDown className="size-3 text-subtle" strokeWidth={1.75} />}
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuRadioGroup value={priority} onValueChange={(v) => actions.updateTask(ref, { priority: v as Priority })}>
                  {(["high", "medium", "low"] as const).map((p) => (
                    <DropdownMenuRadioItem key={p} value={p}>
                      <span className={PRIORITY_CLASS[p]}>{PRIORITY_LABEL[p]}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </dd>

          <dt className="text-2xs text-subtle">Due</dt>
          <dd className="flex items-center gap-1">
            <DueField value={task.due} disabled={readOnly} onChange={(due, session) => actions.updateTask(ref, { due }, { key: `due:${key}:${session}` })} />
          </dd>

          <dt className="text-2xs text-subtle">Milestone</dt>
          <dd className="min-w-0">
            <DropdownMenu>
              <DropdownMenuTrigger className={cn(field, "max-w-full")} disabled={readOnly}>
                <span className="truncate">{milestone.title}</span>
                {!readOnly && <ChevronDown className="size-3 flex-none text-subtle" strokeWidth={1.75} />}
              </DropdownMenuTrigger>
              <DropdownMenuContent className="max-w-80">
                <DropdownMenuRadioGroup
                  value={String(milestoneIndex)}
                  onValueChange={(v) => {
                    if (Number(v) !== milestoneIndex) actions.moveToMilestone(ref, Number(v));
                  }}
                >
                  {milestones.map((title, i) => (
                    <DropdownMenuRadioItem key={i} value={String(i)}>
                      <span className="truncate">{title}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </dd>

          <dt className="text-2xs text-subtle">Tags</dt>
          <dd className="flex min-h-7 flex-wrap items-center gap-1 px-2">
            {task.tags.map((t) => (
              <span key={t} className="chip">
                {t}
                {!readOnly && (
                  <button
                    type="button"
                    className="-mr-1 grid size-3.5 place-items-center rounded-xs hover:text-foreground"
                    aria-label={`Remove tag ${t}`}
                    onClick={() => actions.updateTask(ref, { tags: task.tags.filter((x) => x !== t) })}
                  >
                    <X className="size-2.5" strokeWidth={2} />
                  </button>
                )}
              </span>
            ))}
            {!readOnly &&
              (tagDraft === null ? (
                <button type="button" className="chip hover:text-foreground" aria-label="Add tag" onClick={() => setTagDraft("")}>
                  <Plus className="size-3" strokeWidth={1.75} />
                  {task.tags.length === 0 && "Add tag"}
                </button>
              ) : (
                <input
                  autoFocus
                  aria-label="New tag"
                  value={tagDraft}
                  placeholder="tag"
                  className="chip w-24 bg-transparent text-foreground outline-none"
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addTag(tagDraft);
                      setTagDraft("");
                    }
                  }}
                  onBlur={() => {
                    addTag(tagDraft);
                    // One tick later, so focus can move first (see InlineAdd).
                    window.setTimeout(() => setTagDraft(null), 0);
                  }}
                />
              ))}
            {readOnly && task.tags.length === 0 && <span className="text-2xs text-subtle">None</span>}
          </dd>
        </dl>

        <section className="mt-5">
          <h3 className="text-xs font-semibold">
            Subtasks <span className="tnum font-normal text-subtle">{subs.length ? `${subsDone}/${subs.length}` : "0"}</span>
          </h3>
          {subs.length > 0 && (
            <div className="meter mt-2">
              <span style={{ width: `${(subsDone / subs.length) * 100}%` }} />
            </div>
          )}
          <ul className="mt-2 space-y-px">
            <SortableSubtasks
              items={subs}
              disabled={readOnly}
              onMove={(from, to) => actions.moveSubtask(ref, from, to)}
              render={(s, i, sortable) => (
                <li
                  ref={sortable.ref}
                  style={sortable.style}
                  className={cn(
                    "group -ml-4 flex items-center gap-2 rounded-sm py-1 pr-2 text-sm hover:bg-muted",
                    s.done && "text-muted-foreground",
                    sortable.isDragging && "bg-muted",
                  )}
                >
                  {readOnly ? <span className="size-4 flex-none" /> : <SubtaskGrip handle={sortable.handle} title={s.title} />}
                  <button
                    type="button"
                    disabled={readOnly}
                    className="grid size-4 flex-none place-items-center disabled:cursor-default"
                    aria-label={`${s.done ? "Untick" : "Tick"} ${s.title}`}
                    onClick={() => actions.updateSubtask(ref, i, { done: !s.done })}
                  >
                    <span className={cn("sub-box", s.done && "on")} />
                  </button>
                  <EditableText
                    label={`Subtask ${i + 1}`}
                    value={s.title}
                    disabled={readOnly}
                    className={cn("flex-1 py-0.5", s.done && "line-through decoration-subtle")}
                    onCommit={(title) => {
                      const clean = cleanTitle(title);
                      if (clean) actions.updateSubtask(ref, i, { title: clean });
                    }}
                  />
                  {!readOnly && (
                    <button
                      type="button"
                      className="grid size-5 flex-none place-items-center rounded-xs text-subtle opacity-0 group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100"
                      aria-label={`Delete subtask ${s.title}`}
                      onClick={() => actions.removeSubtask(ref, i)}
                    >
                      <X className="size-3.5" strokeWidth={1.75} />
                    </button>
                  )}
                </li>
              )}
            />
          </ul>
          {!readOnly && (
            <InlineAdd
              label="Add subtask"
              className="mt-1 flex w-full items-center gap-2.5 rounded-sm px-2 py-1.5 text-xs text-subtle hover:bg-muted hover:text-foreground"
              onAdd={(title) => actions.addSubtask(ref, title)}
            />
          )}
        </section>

        <section className="mt-5">
          <h3 className="text-xs font-semibold">Description</h3>
          <EditableText
            label="Description"
            multiline
            value={taskDescription(task)}
            disabled={readOnly}
            placeholder={readOnly ? "No description." : "Add a description…"}
            className="mt-2 min-h-20 rounded-sm border border-border px-3 py-2.5 text-sm leading-5 text-muted-foreground focus:border-border-strong focus:text-foreground"
            onCommit={(text, session) => actions.setDescription(ref, text.replace(/\s+$/, ""), `desc:${key}:${session}`)}
            onIdle={(text, session) => actions.setDescription(ref, text.replace(/\s+$/, ""), `desc:${key}:${session}`)}
          />
        </section>

        {!readOnly && (
          <Button variant="ghost" size="sm" className="mt-5 -ml-2.5 hover:bg-crimson/15 hover:text-foreground" onClick={() => setConfirmDelete(true)}>
            <Trash2 strokeWidth={1.75} />
            Delete task
          </Button>
        )}
      </div>

      {opened && (
        <p role="status" className="flex flex-none items-start gap-1.5 border-t border-border px-3 pt-2 text-2xs leading-4 text-muted-foreground">
          {opened.error ? (
            <>
              <AlertTriangle className="mt-px size-3 flex-none text-ember" strokeWidth={2} />
              {opened.error}
            </>
          ) : (
            <>
              <Check className="mt-px size-3 flex-none text-gold" strokeWidth={2} />
              Prompt copied. Paste it into Claude with Ctrl+V when you're ready.
            </>
          )}
        </p>
      )}
      <div className={cn("flex flex-none gap-2 p-3", !opened && "border-t border-border")}>
        <Button
          disabled={!task.id}
          onClick={async () => {
            await navigator.clipboard.writeText(claudePrompt({ id: task.id!, title: task.title }));
            setCopied(true);
          }}
        >
          {copied ? <Check strokeWidth={1.75} /> : <Copy strokeWidth={1.75} />}
          {copied ? "Copied" : "Copy prompt"}
        </Button>
        <Button
          variant="sunset"
          className="flex-1"
          disabled={!task.id}
          title={`Open this project in ${CLAUDE_APP_LABEL[app]} with Claude, and copy this task's prompt`}
          onClick={async () => {
            setOpened({ error: await openClaude(path, claudePrompt({ id: task.id!, title: task.title })) });
          }}
        >
          <Terminal className="size-4" strokeWidth={1.75} />
          Work on this in {CLAUDE_APP_LABEL[app]}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this task?"
        description={`"${task.title}" will be removed from roadmap.md${subs.length ? `, with its ${subs.length} subtask${subs.length === 1 ? "" : "s"}` : ""}${taskDescription(task) ? " and its description" : ""}. Ctrl+Z brings it back.`}
        confirmLabel="Delete task"
        onConfirm={() => actions.removeTask(ref)}
      />
    </>
  );
}

/**
 * A date picker that saves as soon as a full date is picked. Typing a year one digit at a time
 * passes through dates like 0002-12-05, so years before 1900 wait until the date is finished;
 * all changes in one visit to the field share one undo step.
 */
function DueField({
  value,
  disabled,
  onChange,
}: {
  value: string | undefined;
  disabled: boolean;
  onChange: (due: string | undefined, session: number) => void;
}) {
  const [draft, setDraft] = useState(value ?? "");
  const [session, setSession] = useState(0);
  useEffect(() => setDraft(value ?? ""), [value]);

  return (
    <>
      <label className={cn(field, "font-mono text-xs focus-within:bg-muted", disabled && "pointer-events-none")}>
        <CalendarDays className="size-3.5 flex-none text-subtle" strokeWidth={1.75} />
        <input
          type="date"
          aria-label="Due date"
          value={draft}
          disabled={disabled}
          className={cn("bg-transparent outline-none [&::-webkit-calendar-picker-indicator]:hidden", !draft && "text-subtle")}
          onFocus={() => setSession((s) => s + 1)}
          onClick={(e) => e.currentTarget.showPicker?.()}
          onChange={(e) => {
            const v = e.target.value;
            setDraft(v);
            if (v === "") onChange(undefined, session);
            else if (Number(v.slice(0, 4)) >= 1900) onChange(v, session);
          }}
        />
      </label>
      {value && !disabled && (
        <button
          type="button"
          className="grid size-6 place-items-center rounded-xs text-subtle hover:bg-muted hover:text-foreground"
          aria-label="Clear due date"
          onClick={() => onChange(undefined, -1)}
        >
          <X className="size-3.5" strokeWidth={1.75} />
        </button>
      )}
    </>
  );
}
