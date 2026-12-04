// App state: the projects listed in config.json, each with its parsed roadmap.
import { create } from "zustand";
import * as api from "@/lib/projects/api";
import {
  folderName,
  loadProject,
  newProjectMeta,
  newRoadmapText,
  nextFreeColor,
  normalizePath,
  samePath,
  type Config,
  type Project,
  type ProjectColor,
  type ProjectType,
} from "@/lib/projects/model";
import { todayISO } from "@/lib/dates";
import { useNav } from "./nav";

/** A picked folder that has no `.horizon/` yet, waiting for the Add project dialog. */
export interface PendingFolder {
  path: string;
  name: string;
  color: ProjectColor;
}

type ProjectsState = {
  status: "loading" | "ready" | "error";
  /** Why loading failed (e.g. config.json is broken). Adding and removing stay off so it's never overwritten. */
  error: string | null;
  config: Config;
  projects: Project[];
  pending: PendingFolder | null;
  /** The last add/remove that failed, shown as a banner until dismissed. */
  actionError: string | null;
  dismissError: () => void;

  load: () => Promise<void>;
  /** Re-reads one project's files. */
  refresh: (path: string) => Promise<void>;
  /** Puts a project in after a save (or a reload during one). A load already running is ignored. */
  replaceProject: (project: Project) => void;
  /** Opens the folder picker and adds the folder, or asks for details first if it's new to Horizon. */
  addFromPicker: () => Promise<void>;
  /** Finishes adding the pending folder: creates `.horizon/` and lists it. */
  confirmPending: (details: { name: string; type: ProjectType; color: ProjectColor }) => Promise<void>;
  cancelPending: () => void;
  /** Takes a project off the list. Its folder and files are left alone. */
  remove: (path: string) => Promise<void>;
};

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function readOne(path: string): Promise<Project> {
  try {
    return loadProject(path, await api.readProject(path));
  } catch (e) {
    const p = loadProject(path, { folderExists: false, projectJson: null, roadmap: null, roadmapModified: null });
    return { ...p, problem: { kind: "read-failed", message: message(e) } };
  }
}

function parseConfig(text: string | null): Config {
  if (text === null) return { projects: [] };
  const raw: unknown = JSON.parse(text);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("config.json must be a JSON object.");
  const c = raw as Config;
  const projects = Array.isArray(c.projects) ? c.projects.filter((p) => p && typeof p.path === "string") : [];
  return { ...c, projects: [...projects].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) };
}

export const useProjects = create<ProjectsState>((set, get) => {
  /**
   * Bumped by every load and every change to the list. A load whose number is no longer current
   * throws its result away, so a reload that started before an add can't undo it.
   */
  let version = 0;

  /** Saves config.json with a new project list, renumbering `order`. */
  async function saveProjects(projects: Config["projects"]) {
    version++;
    const config: Config = { ...get().config, projects: projects.map((p, order) => ({ ...p, order })) };
    await api.writeConfig(config);
    set({ config });
  }

  async function addToList(path: string) {
    await saveProjects([...get().config.projects, { path, pinned: false, order: 0 }]);
    const project = await readOne(path);
    // A reload may already have listed it.
    set({ projects: [...get().projects.filter((p) => p.path !== path), project] });
    useNav.getState().openProject(path);
  }

  return {
    status: "loading",
    error: null,
    config: { projects: [] },
    projects: [],
    pending: null,
    actionError: null,
    dismissError: () => set({ actionError: null }),

    load: async () => {
      if (!api.isTauri()) {
        set({ status: "error", error: "Project folders can only be read in the desktop app. Run it with pnpm tauri dev." });
        return;
      }
      const mine = ++version;
      try {
        const config = parseConfig(await api.readConfig());
        const projects = await Promise.all(config.projects.map((p) => readOne(p.path)));
        if (mine === version) set({ status: "ready", error: null, config, projects });
      } catch (e) {
        if (mine === version) set({ status: "error", error: `Can't read Horizon's config.json: ${message(e)}` });
      }
    },

    refresh: async (path) => {
      version++;
      const project = await readOne(path);
      set({ projects: get().projects.map((p) => (p.path === path ? project : p)) });
    },

    replaceProject: (project) => {
      version++;
      set({ projects: get().projects.map((p) => (p.path === project.path ? project : p)) });
    },

    addFromPicker: async () => {
      if (get().status !== "ready") return;
      try {
        const picked = await api.pickFolder();
        if (!picked) return;
        const path = normalizePath(picked);
        const existing = get().projects.find((p) => samePath(p.path, path));
        if (existing) {
          useNav.getState().openProject(existing.path);
          return;
        }
        const files = await api.readProject(path);
        if (files.projectJson !== null) {
          await addToList(path);
          return;
        }
        const used = get().projects.map((p) => p.meta.color);
        set({ pending: { path, name: folderName(path), color: nextFreeColor(used) } });
      } catch (e) {
        set({ actionError: `Couldn't add the project: ${message(e)}` });
      }
    },

    confirmPending: async ({ name, type, color }) => {
      const pending = get().pending;
      if (!pending) return;
      const meta = newProjectMeta({ name, type, color }, crypto.randomUUID(), new Date());
      await api.createProject(pending.path, JSON.stringify(meta, null, 2) + "\n", newRoadmapText(todayISO()));
      await addToList(pending.path);
      set({ pending: null });
    },

    cancelPending: () => set({ pending: null }),

    remove: async (path) => {
      try {
        await saveProjects(get().config.projects.filter((p) => !samePath(p.path, path)));
      } catch (e) {
        set({ actionError: `Couldn't remove the project: ${message(e)}` });
        return;
      }
      set({ projects: get().projects.filter((p) => p.path !== path) });
      const nav = useNav.getState();
      if (nav.page === "project" && nav.projectPath === path) nav.go("dashboard");
    },
  };
});
