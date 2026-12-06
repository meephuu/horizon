// Live updates (docs/SPEC.md → 4.4): when roadmap.md changes on disk, the project reloads at once,
// the changes are written to log.jsonl as `source: claude` (a Claude session is live in that project)
// or `source: user` (an edit by hand), and the tasks Claude changed briefly stand out in the List and Board.
// Horizon's own saves are logged as `source: user` from the editor store (`logChanges`).
import { create } from "zustand";
import * as api from "@/lib/projects/api";
import { changedTaskKeys, liveSession, logLines, roadmapChanges, type Source } from "@/lib/projects/changes";
import { loadProject } from "@/lib/projects/model";
import type { Roadmap } from "@/lib/roadmap";
import { useProjects } from "./projects";

/** How long a changed task stands out (the CSS animation in index.css is a little shorter). */
const FLASH_MS = 3000;
/** Enough of the log's end to find the live session. */
const LOG_TAIL_BYTES = 64 * 1024;

type LiveState = {
  /** Per project: the `taskKey`s of tasks Claude just changed. */
  flashes: Record<string, Set<string> | undefined>;
};

export const useLive = create<LiveState>(() => ({ flashes: {} }));

const timers = new Map<string, ReturnType<typeof setTimeout>>();

function flash(path: string, keys: Set<string>) {
  if (keys.size === 0) return;
  const old = useLive.getState().flashes[path];
  useLive.setState((s) => ({ flashes: { ...s.flashes, [path]: new Set([...(old ?? []), ...keys]) } }));
  clearTimeout(timers.get(path));
  timers.set(
    path,
    setTimeout(() => useLive.setState((s) => ({ flashes: { ...s.flashes, [path]: undefined } })), FLASH_MS),
  );
}

/** Whether this task (by `taskKey`) should stand out right now. */
export const useFlashing = (path: string, key: string) => useLive((s) => s.flashes[path]?.has(key) ?? false);

/** Writes what changed between two versions of a roadmap to log.jsonl. Never throws: the log is a nice-to-have. */
export function logChanges(path: string, before: Roadmap | null, after: Roadmap | null, source: Source, sessionId?: string) {
  const lines = logLines(roadmapChanges(before, after), source, new Date(), sessionId);
  if (lines.length > 0) api.appendLog(path, lines).catch((e) => console.warn(`Couldn't write the activity log for ${path}:`, e));
}

/** Waits for saves already running for this project (set by the editor store, which owns the save queue). */
let whenSaved: (path: string) => Promise<unknown> = async () => {};
export const setSaveQueue = (fn: (path: string) => Promise<unknown>) => {
  whenSaved = fn;
};

/** A project's files changed on disk: reload it, log what changed and by whom, flash Claude's changes. */
async function onDiskChange(path: string) {
  // Horizon's own save also changes the file. Waiting for it means its new text is in the store by now,
  // so the check below sees "nothing new" and does nothing.
  await whenSaved(path);
  const before = useProjects.getState().projects.find((p) => p.path === path);
  if (!before) return;
  const files = await api.readProject(path);
  const after = loadProject(path, files);
  const roadmapChanged = files.roadmap !== before.roadmapText;
  if (!roadmapChanged && JSON.stringify(after.meta) === JSON.stringify(before.meta) && after.problem?.kind === before.problem?.kind) return;
  useProjects.getState().replaceProject(after);
  if (!roadmapChanged) return;

  let sessionId: string | null = null;
  try {
    sessionId = liveSession(await api.readLog(path, LOG_TAIL_BYTES), new Date());
  } catch {
    // No readable log: treat it as an edit by hand.
  }
  const changes = roadmapChanges(before.roadmap, after.roadmap);
  logChanges(path, before.roadmap, after.roadmap, sessionId ? "claude" : "user", sessionId ?? undefined);
  if (sessionId) flash(path, changedTaskKeys(changes));
}

let watched = "";

/** Keeps the watcher's list in step with the project list. */
function syncWatchList() {
  const paths = useProjects.getState().projects.map((p) => p.path);
  const key = JSON.stringify([...paths].sort());
  if (key === watched) return;
  watched = key;
  api.watchProjects(paths).catch((e) => console.warn("Couldn't watch project files:", e));
}

/** Starts live updates. Call once when the app starts; returns a stop function. */
export function startLiveUpdates(): () => void {
  if (!api.isTauri()) return () => {};
  const queues = new Map<string, Promise<void>>();
  const stopListening = api.onProjectFilesChanged((path) => {
    // One change at a time per project, in order.
    const next = (queues.get(path) ?? Promise.resolve()).then(() => onDiskChange(path)).catch((e) => console.warn(`Live update failed for ${path}:`, e));
    queues.set(path, next);
  });
  syncWatchList();
  const stopSync = useProjects.subscribe(syncWatchList);
  return () => {
    stopSync();
    stopListening.then((stop) => stop());
    watched = "";
  };
}
