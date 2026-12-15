// Each project's newest commits, for the Dashboard: Recent activity's Git rows, "You left off in…" and the
// project cards' times. Read while the Dashboard is open (`useRecentCommits`), without file / line counts
// (those can take seconds in a big repo), once now, every 30 s and on window focus.
import { useEffect } from "react";
import { create } from "zustand";
import * as api from "@/lib/projects/api";
import { refreshGit } from "@/lib/projects/refreshGit";
import type { Project } from "@/lib/projects/model";
import type { Commit } from "@/lib/projects/timeline";

/** Enough for the 8 activity rows even if one project has all of them. */
export const COMMITS_READ = 10;

type CommitsState = {
  /** Per project path: newest first; [] for a folder that isn't a git repo. Missing until read. */
  commits: Record<string, Commit[] | undefined>;
};

export const useCommits = create<CommitsState>(() => ({ commits: {} }));

/** The projects worth reading: listed and with a folder that's there. */
const readable = (p: Project) => p.meta.status !== "archived" && p.problem?.kind !== "missing-folder";

/** Keeps the projects' commits fresh while the calling component is mounted. */
export function useRecentCommits(projects: Project[]) {
  const key = projects
    .filter(readable)
    .map((p) => p.path)
    .join("\n");
  useEffect(() => {
    if (!api.isTauri() || !key) return;
    const stops = key.split("\n").map((path) =>
      refreshGit(
        () => api.gitLog(path, null, COMMITS_READ),
        (log) => useCommits.setState((s) => ({ commits: { ...s.commits, [path]: log.isRepo ? log.commits : [] } })),
        (e) => console.warn(`Couldn't read git for ${path}:`, e),
      ),
    );
    return () => stops.forEach((stop) => stop());
  }, [key]);
}
