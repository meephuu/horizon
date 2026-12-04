import { create } from "zustand";

export type Page = "dashboard" | "my-tasks" | "activity" | "settings";

type NavState = {
  page: Page | "project";
  /** The open project's path when `page` is "project". */
  projectPath: string | null;
  go: (page: Page) => void;
  openProject: (path: string) => void;
};

export const useNav = create<NavState>((set) => ({
  page: "dashboard",
  projectPath: null,
  go: (page) => set({ page, projectPath: null }),
  openProject: (path) => set({ page: "project", projectPath: path }),
}));

export const pageTitles: Record<Page, string> = {
  dashboard: "Dashboard",
  "my-tasks": "My tasks",
  activity: "Activity",
  settings: "Settings",
};
