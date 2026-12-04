// The one save path for every roadmap edit, plus undo/redo. Pure apart from the `write` function
// that's passed in, so it can be tested without Tauri.
//
// Rules (docs/NEXT.md → Decisions for B2):
// - Every edit is saved as a whole new roadmap.md text, but only changed lines differ (the
//   serializer writes untouched lines back byte for byte).
// - Missing {#id}s are assigned on every save.
// - A save only goes ahead if the file on disk still has the text Horizon last read. If you or
//   Claude changed it, Horizon reloads it instead and clears the undo history.
// - A read-only roadmap (one with parse errors) is never written.
// - Undo history holds whole file texts, one step per change, for this run of the app only.
import { assignIds, isReadOnly, serializeRoadmap, type Roadmap } from "@/lib/roadmap";
import { loadProject, withRoadmapText, type Project, type ProjectFiles } from "./model";

export type WriteOutcome = { kind: "saved"; modified: number | null } | { kind: "changed"; files: ProjectFiles };
export type WriteFn = (path: string, text: string, expected: string) => Promise<WriteOutcome>;

export const MAX_HISTORY = 100;

export interface History {
  /** Older file texts, oldest first. Undo writes the last one back. */
  past: string[];
  /** Texts undone, most recent last. Redo writes the last one back. */
  future: string[];
  /** The file text these stacks belong to. If the file is now different, the history is stale. */
  base: string | null;
  /** Saves with the same key in a row make one undo step (e.g. the description while you type). */
  lastKey?: string;
}

export const emptyHistory = (base: string | null): History => ({ past: [], future: [], base });

/** The history if it still belongs to `current`; otherwise (the file was reloaded) a fresh one. */
export function historyFor(h: History | undefined, current: string | null): History {
  return h && h.base === current ? h : emptyHistory(current);
}

export type SaveResult =
  /** Written. `project` has the new text parsed again. */
  | { kind: "saved"; project: Project; history: History }
  /** The edit changed nothing, so nothing was written. */
  | { kind: "unchanged" }
  /** Nothing to undo or redo. */
  | { kind: "empty" }
  /** The roadmap has errors (or no roadmap.md), so it can't be written. */
  | { kind: "read-only" }
  /** The file changed on disk since it was read: nothing was written, `project` is what's there now. */
  | { kind: "reloaded"; project: Project; history: History };

export interface SaveOptions {
  /** false: don't make an undo step (used when only IDs are assigned). Default true. */
  record?: boolean;
  /** Consecutive saves with the same key share one undo step. */
  key?: string;
}

function writable(project: Project): project is Project & { roadmap: Roadmap; roadmapText: string } {
  return project.roadmap !== null && project.roadmapText !== null && !isReadOnly(project.roadmap);
}

async function writeText(project: Project & { roadmapText: string }, text: string, write: WriteFn, history: History): Promise<SaveResult> {
  const outcome = await write(project.path, text, project.roadmapText);
  if (outcome.kind === "changed") {
    const reloaded = loadProject(project.path, outcome.files);
    return { kind: "reloaded", project: reloaded, history: emptyHistory(reloaded.roadmapText) };
  }
  return { kind: "saved", project: withRoadmapText(project, text, outcome.modified), history: { ...history, base: text } };
}

/** Applies `edit` to the project's roadmap and saves it. `edit` may throw (e.g. the task is gone). */
export async function saveEdit(
  project: Project,
  history: History | undefined,
  edit: (r: Roadmap) => Roadmap,
  write: WriteFn,
  options: SaveOptions = {},
): Promise<SaveResult> {
  if (!writable(project)) return { kind: "read-only" };
  const h = historyFor(history, project.roadmapText);
  const text = serializeRoadmap(assignIds(edit(project.roadmap)));
  if (text === project.roadmapText) return { kind: "unchanged" };

  let next: History;
  if (options.record === false) next = { ...h, lastKey: undefined };
  else if (options.key !== undefined && options.key === h.lastKey) next = { ...h, future: [] };
  else next = { past: [...h.past, project.roadmapText].slice(-MAX_HISTORY), future: [], base: h.base, lastKey: options.key };
  return writeText(project, text, write, next);
}

export async function undo(project: Project, history: History | undefined, write: WriteFn): Promise<SaveResult> {
  if (!writable(project)) return { kind: "read-only" };
  const h = historyFor(history, project.roadmapText);
  const target = h.past[h.past.length - 1];
  if (target === undefined) return { kind: "empty" };
  return writeText(project, target, write, { past: h.past.slice(0, -1), future: [...h.future, project.roadmapText], base: h.base });
}

export async function redo(project: Project, history: History | undefined, write: WriteFn): Promise<SaveResult> {
  if (!writable(project)) return { kind: "read-only" };
  const h = historyFor(history, project.roadmapText);
  const target = h.future[h.future.length - 1];
  if (target === undefined) return { kind: "empty" };
  return writeText(project, target, write, { past: [...h.past, project.roadmapText], future: h.future.slice(0, -1), base: h.base });
}
