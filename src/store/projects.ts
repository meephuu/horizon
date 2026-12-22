// App state: the projects listed in config.json, each with its parsed roadmap.
import { create } from "zustand";
import * as api from "@/lib/projects/api";
import {
  editProjectJson,
  folderName,
  loadProject,
  newProjectMeta,
  nextFreeColor,
  normalizePath,
  parseProjectMeta,
  reorderPaths,
  samePath,
  type Config,
  type MetaChanges,
  type Project,
  type ProjectColor,
  type ProjectType,
} from "@/lib/projects/model";
import { useNav } from "./nav";

/** A picked folder that has no `.horizon/` yet, waiting for the Add Project modal. */
export interface PendingFolder {
  path: string;
  name: string;
  color: ProjectColor;
  /** What was found in it: git, stack, TODO.md / ROADMAP.md (src-tauri/src/inspect.rs). */
  info: api.FolderInfo;
}

/** What the Add Project modal hands over. */
export interface NewProjectDetails {
  name: string;
  type: ProjectType;
  color: ProjectColor;
  /** The text of the new roadmap.md (empty with one v0.1 milestone, or imported). */
  roadmap: string;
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
  /**
   * Opens the folder picker and adds the folder, or asks for details first if it's new to Horizon. With the modal
   * already open ("Change folder"), a cancelled pick keeps the folder it had.
   */
  addFromPicker: () => Promise<void>;
  /** Finishes adding the pending folder: creates `.horizon/`, lists the project and opens it. Throws. */
  confirmPending: (details: NewProjectDetails) => Promise<void>;
  cancelPending: () => void;
  /** Takes a project off the list. Its folder and files are left alone. */
  remove: (path: string) => Promise<void>;
  /** Puts the projects at `paths` (the sidebar's, so not the archived ones) in that order. Saved in config.json. */
  reorder: (paths: string[]) => Promise<void>;
  /**
   * Points a listed project at the folder it was moved to (which must have `.horizon/project.json`), keeping its place
   * in the list. Resolves to the new path. Throws with a readable message.
   */
  relink: (from: string, picked: string) => Promise<string>;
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
          set({ pending: null });
          useNav.getState().openProject(existing.path);
          return;
        }
        const info = await api.inspectFolder(path);
        if (!info.exists) throw new Error(`The folder ${path} doesn't exist.`);
        if (info.hasHorizon) {
          set({ pending: null });
          await addToList(path);
          return;
        }
        const used = get().projects.map((p) => p.meta.color);
        set({ pending: { path, name: folderName(path), color: nextFreeColor(used), info } });
      } catch (e) {
        set({ actionError: `Couldn't add the project: ${message(e)}` });
      }
    },

    confirmPending: async ({ name, type, color, roadmap }) => {
      const pending = get().pending;
      if (!pending) return;
      const meta = newProjectMeta({ name, type, color }, crypto.randomUUID(), new Date());
      await api.createProject(pending.path, JSON.stringify(meta, null, 2) + "\n", roadmap);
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

    reorder: async (paths) => {
      const before = get().projects;
      const order = reorderPaths(before.map((p) => p.path), paths);
      const byPath = (list: Project[]) => [...list].sort((a, b) => order.indexOf(a.path) - order.indexOf(b.path));
      // Show it at once: a dropped project shouldn't jump back while config.json is written.
      set({ projects: byPath(before) });
      try {
        const listed = get().config.projects;
        const place = (path: string) => order.findIndex((p) => samePath(p, path));
        await saveProjects([...listed].sort((a, b) => place(a.path) - place(b.path)));
        // A reload that started just before may have put the old order back.
        set({ projects: byPath(get().projects) });
      } catch (e) {
        const old = before.map((p) => p.path);
        set({
          projects: [...get().projects].sort((a, b) => old.indexOf(a.path) - old.indexOf(b.path)),
          actionError: `Couldn't save the new order: ${message(e)}`,
        });
      }
    },

    relink: async (from, picked) => {
      const to = normalizePath(picked);
      if (samePath(from, to)) return from;
      if (get().projects.some((p) => p.path !== from && samePath(p.path, to))) throw new Error("That folder is already in Horizon.");
      const files = await api.readProject(to);
      if (files.projectJson === null) throw new Error(`${to} has no .horizon/project.json. Pick the folder this project was moved to.`);
      await saveProjects(get().config.projects.map((p) => (samePath(p.path, from) ? { ...p, path: to } : p)));
      const project = loadProject(to, files);
      set({ projects: get().projects.map((p) => (p.path === from ? project : p)) });
      return to;
    },
  };
});

/**
 * Changes some project.json fields (project Settings, the Claude switches), keeping every other field, and puts the
 * new meta in the store. Throws with a readable message.
 */
export async function updateProjectMeta(path: string, changes: MetaChanges): Promise<void> {
  const files = await api.readProject(path);
  if (files.projectJson === null) throw new Error("project.json is missing.");
  const text = editProjectJson(files.projectJson, changes);
  if (text !== files.projectJson) await api.writeProjectJson(path, text, files.projectJson);
  const project = useProjects.getState().projects.find((p) => p.path === path);
  if (project) useProjects.getState().replaceProject({ ...project, meta: parseProjectMeta(text, path) });
}
