// Every roadmap edit in the UI goes through `useEditor.edit()`: one save path with undo/redo.
// The rules live in src/lib/projects/save.ts; this store queues saves per project (so two quick
// clicks never race), keeps the undo history and shows what happened.
import { create } from "zustand";
import * as api from "@/lib/projects/api";
import { historyFor, redo, saveEdit, undo, type History, type SaveOptions, type SaveResult } from "@/lib/projects/save";
import type { Roadmap } from "@/lib/roadmap";
import { logChanges, setSaveQueue } from "./live";
import { useProjects } from "./projects";

export interface Notice {
  kind: "reloaded" | "error";
  text: string;
}

type EditorState = {
  /** Undo history per project path, for this run of the app only. */
  histories: Record<string, History>;
  /** A banner on the project page until dismissed. */
  notices: Record<string, Notice | undefined>;
  /** A short note next to the toolbar ("Undone", "Nothing to undo"); `id` restarts its timer. */
  flash: { path: string; text: string; id: number } | null;

  /** Applies `fn` to the roadmap and saves it. Resolves to true when it was written. */
  edit: (path: string, fn: (r: Roadmap) => Roadmap, options?: SaveOptions) => Promise<boolean>;
  undo: (path: string) => Promise<void>;
  redo: (path: string) => Promise<void>;
  dismissNotice: (path: string) => void;
  showNotice: (path: string, notice: Notice) => void;
};

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const queues = new Map<string, Promise<unknown>>();
// Live updates wait for these, so Horizon's own saves aren't mistaken for changes made outside it.
setSaveQueue((path) => queues.get(path) ?? Promise.resolve());
let flashId = 0;

export const useEditor = create<EditorState>((set, get) => {
  /** Runs one save after the ones already queued for this project. */
  function run(path: string, step: (history: History | undefined) => Promise<SaveResult>, label?: { done: string; empty: string }) {
    const previous = queues.get(path) ?? Promise.resolve();
    const next = previous.then(async (): Promise<boolean> => {
      const project = useProjects.getState().projects.find((p) => p.path === path);
      if (!project) return false;
      let result: SaveResult;
      try {
        result = await step(get().histories[path]);
      } catch (e) {
        set({ notices: { ...get().notices, [path]: { kind: "error", text: `Couldn't save: ${message(e)}` } } });
        return false;
      }
      const flash = (text: string) => set({ flash: { path, text, id: ++flashId } });
      switch (result.kind) {
        case "saved":
          useProjects.getState().replaceProject(result.project);
          logChanges(path, project.roadmap, result.project.roadmap, "user");
          set({ histories: { ...get().histories, [path]: result.history }, notices: { ...get().notices, [path]: undefined } });
          if (label) flash(label.done);
          return true;
        case "reloaded":
          useProjects.getState().replaceProject(result.project);
          set({
            histories: { ...get().histories, [path]: result.history },
            notices: {
              ...get().notices,
              [path]: {
                kind: "reloaded",
                text: "roadmap.md was changed outside Horizon (in your editor or by Claude), so Horizon loaded the new version. Your last change wasn't saved: make it again if you still need it.",
              },
            },
          });
          return false;
        case "read-only":
          set({ notices: { ...get().notices, [path]: { kind: "error", text: "roadmap.md has errors, so Horizon won't change it. Fix the file first." } } });
          return false;
        case "empty":
          if (label) flash(label.empty);
          return false;
        case "unchanged":
          return false;
      }
    });
    queues.set(path, next.catch(() => undefined));
    return next;
  }

  const current = (path: string) => useProjects.getState().projects.find((p) => p.path === path)!;

  return {
    histories: {},
    notices: {},
    flash: null,

    edit: (path, fn, options) => run(path, (h) => saveEdit(current(path), h, fn, api.writeRoadmap, options)),
    undo: async (path) => {
      await run(path, (h) => undo(current(path), h, api.writeRoadmap), { done: "Undone", empty: "Nothing to undo" });
    },
    redo: async (path) => {
      await run(path, (h) => redo(current(path), h, api.writeRoadmap), { done: "Redone", empty: "Nothing to redo" });
    },
    dismissNotice: (path) => set({ notices: { ...get().notices, [path]: undefined } }),
    showNotice: (path, notice) => set({ notices: { ...get().notices, [path]: notice } }),
  };
});

/** Whether undo / redo have something to do for this project (history from before a reload doesn't count). */
export function useUndoState(path: string): { canUndo: boolean; canRedo: boolean } {
  const text = useProjects((s) => s.projects.find((p) => p.path === path)?.roadmapText ?? null);
  const h = useEditor((s) => s.histories[path]);
  const valid = historyFor(h, text);
  return { canUndo: valid.past.length > 0, canRedo: valid.future.length > 0 };
}
