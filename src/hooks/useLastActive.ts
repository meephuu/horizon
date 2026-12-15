import { useMemo } from "react";
import { lastActiveAt } from "@/lib/projects/summary";
import type { Project } from "@/lib/projects/model";
import { useActivity } from "@/store/activity";
import { useCommits } from "@/store/commits";

/**
 * When each project last saw work: roadmap.md's save, its log (you or Claude) or a commit (commits only while
 * `useRecentCommits` reads them, i.e. on the Dashboard). Returns a lookup for `focusProject` and the cards.
 */
export function useLastActive(projects: Project[]): (p: Project) => number | null {
  const logs = useActivity((s) => s.logs);
  const commits = useCommits((s) => s.commits);
  return useMemo(() => {
    const at = new Map(projects.map((p) => [p.path, lastActiveAt(p, logs[p.path], commits[p.path])]));
    return (p: Project) => at.get(p.path) ?? p.roadmapModified;
  }, [projects, logs, commits]);
}
