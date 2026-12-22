// How each project's Roadmap tab is set up (filters, folded milestones, open drawer). Kept in
// memory for this run of the app, so leaving a project and coming back keeps your view.
import { create } from "zustand";
import { DEFAULT_FILTERS, type TaskFilters, type TaskRef } from "@/lib/roadmap";

export type RoadmapViewMode = "list" | "board" | "timeline";
export type ProjectTab = "overview" | "roadmap" | "notes" | "activity" | "settings";

export interface ProjectView {
  tab: ProjectTab;
  mode: RoadmapViewMode;
  filters: TaskFilters;
  /** Milestone index → unfolded? Missing means "use the default" (active milestones open). */
  open: Record<number, boolean>;
  /** Milestones whose "N done" fold is open. */
  showDone: Record<number, boolean>;
  /** Tasks whose subtasks are unfolded in the list, by ID or position key. */
  expanded: Record<string, boolean>;
  /** The milestone the Board shows, by index. Missing means the focus milestone (active, due soonest). */
  boardMilestone?: number;
  /** The milestone the Overview shows, by index. Missing means the focus milestone. */
  overviewMilestone?: number;
  /** The toolbar's "+ Task" bumps `n` to open the add field at the bottom of `milestone`. */
  addTask: { milestone: number; n: number } | null;
}

const freshView = (): ProjectView => ({
  tab: "overview",
  mode: "list",
  filters: DEFAULT_FILTERS,
  open: {},
  showDone: {},
  expanded: {},
  addTask: null,
});

type ViewState = {
  views: Record<string, ProjectView>;
  /** The task open in the drawer. */
  drawer: { path: string; ref: TaskRef } | null;
  update: (path: string, fn: (v: ProjectView) => Partial<ProjectView>) => void;
  openDrawer: (path: string, ref: TaskRef) => void;
  closeDrawer: () => void;
};

export const useRoadmapView = create<ViewState>((set, get) => ({
  views: {},
  drawer: null,
  update: (path, fn) => {
    const v = get().views[path] ?? freshView();
    set({ views: { ...get().views, [path]: { ...v, ...fn(v) } } });
  },
  openDrawer: (path, ref) => set({ drawer: { path, ref } }),
  closeDrawer: () => set({ drawer: null }),
}));

export function useProjectView(path: string): ProjectView {
  return useRoadmapView((s) => s.views[path]) ?? FALLBACK;
}
const FALLBACK = freshView();

/** Key for a task in `expanded`: its ID, or its position while it has none. */
export const refKey = (ref: TaskRef): string => ref.id ?? `@${ref.milestone}:${ref.item}`;

/**
 * Opens a project's Roadmap list with the "add task" field open at the bottom of a milestone (the Dashboard's empty
 * Focus card). The caller opens the project itself.
 */
export function showAddTask(path: string, milestone: number): void {
  useRoadmapView.getState().update(path, (v) => ({
    tab: "roadmap",
    mode: "list",
    open: { ...v.open, [milestone]: true },
    addTask: { milestone, n: (v.addTask?.n ?? 0) + 1 },
  }));
}

/** Opens a project's Roadmap list with one milestone unfolded (the Timeline's rows). */
export function showMilestone(path: string, milestone: number): void {
  useRoadmapView.getState().update(path, (v) => ({ tab: "roadmap", mode: "list", open: { ...v.open, [milestone]: true } }));
}

/** Opens a project's Roadmap tab. The caller opens the project itself. */
export function showRoadmap(path: string): void {
  useRoadmapView.getState().update(path, () => ({ tab: "roadmap" }));
}
