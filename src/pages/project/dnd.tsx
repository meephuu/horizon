// Drag and drop for tasks (List and Board) and subtasks. Every drop is one roadmap edit, so it
// goes through the same save + undo path as any other change (see actions.ts).
//
// Tasks: a row or card is both draggable and a drop target. Where the pointer is on the target
// (top or bottom half) decides "before" or "after"; a line shows where the task will land.
// A milestone (List) or a column (Board) is a drop zone too: dropping on its empty space lands
// next to its nearest task, or at its end when it shows none (folded, empty, or Done folded).
// Holding a task over a folded milestone for a moment unfolds it (MilestoneGroup).
//
// Subtasks: a plain sortable list per task, dragged by a grip handle (keyboard: Space, arrows,
// Space).
import { useCallback, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { create } from "zustand";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import { columnOf, type BoardColumn, type TaskEntry, type TaskRef, type TaskStatus } from "@/lib/roadmap";
import { refKey } from "@/store/roadmapView";
import type { RoadmapActions } from "./actions";
import { StatusDot } from "./parts";

/** Where tasks can be dropped: a milestone in the List, or a column on the Board. */
export interface Zone {
  key: string;
  milestone: number;
  /** Board only: dropping here gives the task this column's status. */
  column?: BoardColumn;
  /** Board only: the column's last task, so a drop on the column itself lands after it. */
  last?: TaskRef;
}

type TaskData = { type: "task"; entry: TaskEntry; zone: Zone };
type ZoneData = { type: "zone"; zone: Zone };
type DropData = TaskData | ZoneData;

/** Where the dragged task would land right now: next to a task (by its key) or at the end of a zone. */
type Indicator = { target: string; side: "before" | "after" | "end" } | null;
const useIndicator = create<{ value: Indicator }>(() => ({ value: null }));
const setIndicator = (value: Indicator) => {
  const old = useIndicator.getState().value;
  if (old?.target !== value?.target || old?.side !== value?.side) useIndicator.setState({ value });
};

const sameRef = (a: TaskRef, b: TaskRef) => refKey(a) === refKey(b);

/** The status a task gets when it moves into `zone`; undefined keeps it (and keeps cancelled tasks cancelled within Done). */
function statusFor(zone: Zone, current: TaskStatus): TaskStatus | undefined {
  return zone.column && columnOf(current) !== zone.column ? zone.column : undefined;
}

/** Prefer the task under the pointer; inside a zone but between tasks, its nearest task; otherwise the zone. */
const collide: CollisionDetection = (args) => {
  const within = pointerWithin(args);
  const dataOf = (id: string | number) => args.droppableContainers.find((c) => c.id === id)?.data.current as DropData | undefined;
  const task = within.find((c) => dataOf(c.id)?.type === "task");
  if (task) return [task];
  const zoneHit = within.find((c) => dataOf(c.id)?.type === "zone");
  if (!zoneHit) return [];
  const zoneKey = (dataOf(zoneHit.id) as ZoneData).zone.key;
  const inZone = args.droppableContainers.filter((c) => {
    const d = c.data.current as DropData | undefined;
    return d?.type === "task" && d.zone.key === zoneKey;
  });
  if (!inZone.length) return [zoneHit];
  return closestCenter({ ...args, droppableContainers: inZone }).slice(0, 1);
};

const titleOf = (data: unknown) => ((data as DropData | undefined)?.type === "task" ? (data as TaskData).entry.task.title : "the list");
const announcements: Announcements = {
  onDragStart: ({ active }) => `Picked up ${titleOf(active.data.current)}.`,
  onDragOver: ({ over }) => (over ? `Over ${titleOf(over.data.current)}.` : "Not over a drop place."),
  onDragEnd: ({ active, over }) => (over ? `Dropped ${titleOf(active.data.current)}.` : "Drop cancelled."),
  onDragCancel: () => "Drop cancelled.",
};

/** Wraps the List or the Board. Drops call `actions.placeTask`. */
export function TaskDnd({ actions, children }: { actions: RoadmapActions; children: ReactNode }) {
  const [active, setActive] = useState<TaskEntry | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const onMove = (e: DragMoveEvent) => {
    const over = e.over;
    const data = over?.data.current as DropData | undefined;
    if (!over || !data) return setIndicator(null);
    if (data.type === "zone") return setIndicator({ target: data.zone.key, side: "end" });
    if (over.id === e.active.id) return setIndicator(null);
    const pointerY = (e.activatorEvent as PointerEvent).clientY + e.delta.y;
    setIndicator({ target: refKey(data.entry.ref), side: pointerY < over.rect.top + over.rect.height / 2 ? "before" : "after" });
  };

  const onEnd = (e: DragEndEvent) => {
    const indicator = useIndicator.getState().value;
    setIndicator(null);
    setActive(null);
    const dragged = (e.active.data.current as TaskData | undefined)?.entry;
    const data = e.over?.data.current as DropData | undefined;
    if (!dragged || !data || !indicator) return;
    const status = statusFor(data.zone, dragged.task.status);

    if (data.type === "task") {
      if (sameRef(data.entry.ref, dragged.ref) || indicator.side === "end") return;
      void actions.placeTask(dragged.ref, { milestone: data.zone.milestone, [indicator.side]: data.entry.ref, status });
      return;
    }
    void dropInZone(actions, dragged, data.zone);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collide}
      // Keep measuring while dragging: a milestone can unfold under the pointer and move the others down.
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      accessibility={{ announcements }}
      onDragStart={(e: DragStartEvent) => setActive((e.active.data.current as TaskData).entry)}
      onDragMove={onMove}
      onDragEnd={onEnd}
      onDragCancel={() => {
        setIndicator(null);
        setActive(null);
      }}
    >
      {children}
      <DragOverlay dropAnimation={null}>
        {active && (
          <div className="flex max-w-sm cursor-grabbing items-center gap-2.5 rounded-sm border border-border-strong bg-muted px-2.5 py-2 text-sm shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
            <StatusDot status={active.task.status} />
            <span className="truncate">{active.task.title}</span>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

/** A drop on a zone's own space: the end of a milestone, or after a column's last task. */
function dropInZone(actions: RoadmapActions, dragged: TaskEntry, zone: Zone): Promise<boolean> {
  const status = statusFor(zone, dragged.task.status);
  if (!zone.column) return actions.placeTask(dragged.ref, { milestone: zone.milestone });
  // An empty column, or the task is already its last: only the status changes.
  if (!zone.last || sameRef(zone.last, dragged.ref)) {
    return status ? actions.updateTask(dragged.ref, { status }) : Promise.resolve(false);
  }
  return actions.placeTask(dragged.ref, { milestone: zone.milestone, after: zone.last, status });
}

/** Makes a row or card draggable and a drop target. Put `ref` on the outer element and `handle` on the part you grab. */
export function useTaskDrag(entry: TaskEntry, zone: Zone, disabled: boolean) {
  const key = refKey(entry.ref);
  const data: TaskData = { type: "task", entry, zone };
  const drag = useDraggable({ id: `task:${key}`, data, disabled });
  const drop = useDroppable({ id: `task:${key}`, data, disabled });
  const side = useIndicator((s) => (s.value?.target === key && s.value.side !== "end" ? s.value.side : null));
  const { setNodeRef: setDragNode } = drag;
  const { setNodeRef: setDropNode } = drop;
  const ref = useCallback(
    (el: HTMLElement | null) => {
      setDragNode(el);
      setDropNode(el);
    },
    [setDragNode, setDropNode],
  );
  return {
    ref,
    handle: drag.listeners ?? {},
    isDragging: drag.isDragging,
    side,
    dragKey: key,
  };
}

/** Makes a milestone section or a Board column a drop zone. `active` is true while a drop would land at its end. */
export function useDropZone(zone: Zone, disabled: boolean) {
  const { setNodeRef } = useDroppable({ id: `zone:${zone.key}`, data: { type: "zone", zone } satisfies ZoneData, disabled });
  const active = useIndicator((s) => s.value?.target === zone.key);
  return { ref: setNodeRef, active };
}

/** The line that shows where a dragged task will land. The parent needs `relative`. */
export function DropLine({ side }: { side: "before" | "after" | null }) {
  if (!side) return null;
  return (
    <span
      aria-hidden
      className={cn("pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded-full bg-ember", side === "before" ? "-top-1" : "-bottom-1")}
    />
  );
}

/**
 * Keyboard moves for a focused row or card: Alt+↑ / Alt+↓ move it past its neighbour, and on the
 * Board Alt+← / Alt+→ move it to the next column. Returns true when it handled the key.
 */
export function handleMoveKeys(
  e: KeyboardEvent,
  actions: RoadmapActions,
  entry: TaskEntry,
  siblings: TaskEntry[],
  zone: Zone,
  sideZones?: { left?: Zone; right?: Zone },
): boolean {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.target !== e.currentTarget) return false;
  const i = siblings.findIndex((s) => sameRef(s.ref, entry.ref));
  let move: Promise<boolean> | undefined;
  switch (e.key) {
    case "ArrowUp":
      if (i > 0) move = actions.placeTask(entry.ref, { milestone: zone.milestone, before: siblings[i - 1].ref });
      break;
    case "ArrowDown":
      if (i !== -1 && i < siblings.length - 1) move = actions.placeTask(entry.ref, { milestone: zone.milestone, after: siblings[i + 1].ref });
      break;
    case "ArrowLeft":
    case "ArrowRight": {
      const target = e.key === "ArrowLeft" ? sideZones?.left : sideZones?.right;
      if (!sideZones) return false;
      if (target) move = dropInZone(actions, entry, target);
      break;
    }
    default:
      return false;
  }
  e.preventDefault();
  // The row is drawn again in its new place: give it focus back.
  const key = refKey(entry.ref);
  void move?.then(() =>
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-drag-key="${CSS_escape(key)}"]`)?.focus()),
  );
  return true;
}

const CSS_escape = (s: string) => (typeof window !== "undefined" && window.CSS?.escape ? window.CSS.escape(s) : s);

// ── Subtasks ─────────────────────────────────────────────────────────────────

/**
 * A sortable subtask list. `render` gets each subtask with its index in the file and the props
 * for its row and grip handle. Until the save lands, the dropped order is shown right away.
 */
export function SortableSubtasks<T>({
  items,
  disabled,
  onMove,
  render,
}: {
  items: T[];
  disabled: boolean;
  onMove: (from: number, to: number) => Promise<unknown>;
  render: (item: T, index: number, sortable: SubtaskSortable) => ReactNode;
}) {
  const [pending, setPending] = useState<number[] | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const order = pending && pending.length === items.length ? pending : items.map((_, i) => i);
  const ids = order.map((i) => `sub-${i}`);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (!over || active.id === over.id) return;
        const from = Number(String(active.id).slice(4));
        const to = order.indexOf(Number(String(over.id).slice(4)));
        const next = order.filter((i) => i !== from);
        next.splice(to, 0, from);
        setPending(next);
        void onMove(from, to).finally(() => setPending(null));
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy} disabled={disabled || pending !== null}>
        {order.map((i) => (
          <SortableItem key={`sub-${i}`} id={`sub-${i}`} disabled={disabled || pending !== null}>
            {(sortable) => render(items[i], i, sortable)}
          </SortableItem>
        ))}
      </SortableContext>
    </DndContext>
  );
}

export interface SubtaskSortable {
  ref: (el: HTMLElement | null) => void;
  style: CSSProperties;
  isDragging: boolean;
  /** Spread on the grip button. */
  handle: Record<string, unknown>;
}

function SortableItem({ id, disabled, children }: { id: string; disabled: boolean; children: (s: SubtaskSortable) => ReactNode }) {
  const s = useSortable({ id, disabled });
  return children({
    ref: s.setNodeRef,
    style: { transform: CSS.Translate.toString(s.transform), transition: s.transition, position: "relative", zIndex: s.isDragging ? 10 : undefined },
    isDragging: s.isDragging,
    handle: { ref: s.setActivatorNodeRef, ...s.attributes, ...s.listeners },
  });
}

/** The grip a subtask is dragged by. Shows on hover or focus. */
export function SubtaskGrip({ handle, title }: { handle: Record<string, unknown>; title: string }) {
  return (
    <button
      type="button"
      {...handle}
      aria-label={`Move subtask ${title}`}
      aria-roledescription="sortable"
      className="grid size-4 flex-none cursor-grab place-items-center rounded-xs text-subtle opacity-0 group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100 active:cursor-grabbing"
    >
      <GripVertical className="size-3.5" strokeWidth={1.75} />
    </button>
  );
}
