import { create } from "zustand";

export type Page = "dashboard" | "my-tasks" | "activity" | "settings";

type NavState = {
  page: Page;
  go: (page: Page) => void;
};

export const useNav = create<NavState>((set) => ({
  page: "dashboard",
  go: (page) => set({ page }),
}));

export const pageTitles: Record<Page, string> = {
  dashboard: "Dashboard",
  "my-tasks": "My tasks",
  activity: "Activity",
  settings: "Settings",
};
