// Project Settings actions that touch more than project.json (docs/SPEC.md → 5.6): Relink and Delete Horizon data.
import * as api from "@/lib/projects/api";
import { removeClaudeSetup } from "./claude";
import { useNav } from "./nav";
import { useProjects } from "./projects";
import { useRoadmapView } from "./roadmapView";

/**
 * Relink: pick the folder the project was moved to. The project keeps its place in the list and its page (the
 * open tab, filters…). Resolves to false when the picker was cancelled. Throws with a readable message.
 */
export async function relinkProject(from: string): Promise<boolean> {
  const picked = await api.pickFolder("Where is this project now?");
  if (!picked) return false;
  const to = await useProjects.getState().relink(from, picked);
  if (to === from) return true;
  const { views } = useRoadmapView.getState();
  if (views[from]) useRoadmapView.setState({ views: { ...views, [to]: views[from] } });
  const nav = useNav.getState();
  if (nav.projectPath === from) nav.openProject(to);
  return true;
}

/**
 * Delete Horizon data (decided 2026-12-07: to the Recycle Bin, not for good): takes Horizon's block out of CLAUDE.md
 * and its hooks out of .claude/settings.local.json, moves `.horizon/` to the Recycle Bin, then takes the project off
 * the list. Stops at the first problem, so nothing is left half done without a message. Throws.
 */
export async function deleteHorizonData(path: string): Promise<void> {
  await removeClaudeSetup(path);
  await api.trashHorizonData(path);
  await useProjects.getState().remove(path);
}
