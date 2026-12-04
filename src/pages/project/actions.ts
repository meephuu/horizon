// The roadmap edits the project page can make, each one going through the editor's single save path.
import {
  activateMilestone,
  addMilestone,
  addSubtask,
  addTask,
  moveTask,
  removeMilestone,
  removeSubtask,
  removeTask,
  setTaskDescription,
  updateMilestone,
  updateSubtask,
  updateTask,
  withMilestoneId,
  withTaskId,
  type MilestoneStatus,
  type Priority,
  type Roadmap,
  type TaskRef,
  type TaskStatus,
} from "@/lib/roadmap";
import { todayISO } from "@/lib/dates";
import type { SaveOptions } from "@/lib/projects/save";
import { useEditor } from "@/store/editor";

type TaskPatch = Partial<{ title: string; status: TaskStatus; priority: Priority | undefined; due: string | undefined; tags: string[] }>;

export function roadmapActions(path: string) {
  const edit = (fn: (r: Roadmap) => Roadmap, options?: SaveOptions) => useEditor.getState().edit(path, fn, options);
  const onTask = (ref: TaskRef, op: (r: Roadmap, id: string) => Roadmap, options?: SaveOptions) =>
    edit((r) => withTaskId(r, ref, op), options);
  const onMilestone = (index: number, op: (r: Roadmap, id: string) => Roadmap) => edit((r) => withMilestoneId(r, index, op));

  return {
    /** Saves any missing IDs without making an undo step (before the drawer edits a task by ID). */
    assignIds: () => edit((r) => r, { record: false }),

    updateTask: (ref: TaskRef, patch: TaskPatch, options?: SaveOptions) => onTask(ref, (r, id) => updateTask(r, id, patch), options),
    addTask: (milestoneIndex: number, title: string) =>
      onMilestone(milestoneIndex, (r, id) => addTask(r, id, { title }).roadmap),
    removeTask: (ref: TaskRef) => onTask(ref, (r, id) => removeTask(r, id)),
    /** Moves the task to the end of another milestone. */
    moveToMilestone: (ref: TaskRef, milestoneIndex: number) =>
      onTask(ref, (r, id) => withMilestoneId(r, milestoneIndex, (r2, mid) => moveTask(r2, id, mid, Number.MAX_SAFE_INTEGER))),
    setDescription: (ref: TaskRef, text: string, key?: string) =>
      onTask(ref, (r, id) => setTaskDescription(r, id, text), { key }),

    addSubtask: (ref: TaskRef, title: string) => onTask(ref, (r, id) => addSubtask(r, id, title)),
    updateSubtask: (ref: TaskRef, index: number, patch: Partial<{ title: string; done: boolean }>) =>
      onTask(ref, (r, id) => updateSubtask(r, id, index, patch)),
    removeSubtask: (ref: TaskRef, index: number) => onTask(ref, (r, id) => removeSubtask(r, id, index)),

    updateMilestone: (index: number, patch: Partial<{ title: string; due: string | undefined }>) =>
      onMilestone(index, (r, id) => updateMilestone(r, id, patch)),
    /** Active gets a `start:` of today if it has none (SPEC 3.1). */
    setMilestoneStatus: (index: number, status: MilestoneStatus) =>
      onMilestone(index, (r, id) => (status === "active" ? activateMilestone(r, id, todayISO()) : updateMilestone(r, id, { status }))),
    removeMilestone: (index: number) => onMilestone(index, (r, id) => removeMilestone(r, id)),
    addMilestone: (fields: { title: string; status: "active" | "planned"; due?: string }) =>
      edit((r) => {
        const { roadmap, id } = addMilestone(r, { title: fields.title, due: fields.due, status: fields.status });
        return fields.status === "active" ? activateMilestone(roadmap, id, todayISO()) : roadmap;
      }),
  };
}

export type RoadmapActions = ReturnType<typeof roadmapActions>;
