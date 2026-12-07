// Each project's `.horizon/log.jsonl`, parsed, for the Dashboard's activity cards and the Task drawer's
// History. Read whole when a project is listed, and again whenever the file changes on disk (the
// watcher in watch.rs tells us; Claude's hooks and Horizon itself append to it).
import { create } from "zustand";
import * as api from "@/lib/projects/api";
import { parseLog, type LogEvent } from "@/lib/projects/activity";
import { useProjects } from "./projects";

/**
 * Logs are read whole: about 150 bytes a line, so even a busy year stays far below this. Past it, only
 * the newest part is read (the chart only needs 13 weeks).
 */
const MAX_LOG_BYTES = 8 * 1024 * 1024;

type ActivityState = {
  /** Per project path: its log, oldest first. Missing until read. */
  logs: Record<string, LogEvent[] | undefined>;
};

export const useActivity = create<ActivityState>(() => ({ logs: {} }));

const reading = new Map<string, Promise<void>>();

/** Reads one project's log again. Reads for the same project run one after another. */
export function reloadLog(path: string): Promise<void> {
  const next = (reading.get(path) ?? Promise.resolve()).then(async () => {
    try {
      const events = parseLog(await api.readLog(path, MAX_LOG_BYTES));
      // The project may have been removed meanwhile.
      if (!useProjects.getState().projects.some((p) => p.path === path)) return;
      useActivity.setState((s) => ({ logs: { ...s.logs, [path]: events } }));
    } catch (e) {
      console.warn(`Couldn't read the activity log for ${path}:`, e);
    }
  });
  reading.set(path, next);
  return next;
}

/** Reads logs for newly listed projects and forgets removed ones. */
function syncProjects() {
  const paths = useProjects.getState().projects.map((p) => p.path);
  const logs = useActivity.getState().logs;
  for (const path of paths) if (!(path in logs)) reloadLog(path);
  const gone = Object.keys(logs).filter((p) => !paths.includes(p));
  if (gone.length) {
    useActivity.setState((s) => {
      const next = { ...s.logs };
      for (const p of gone) delete next[p];
      return { logs: next };
    });
  }
}

/** Starts reading logs. Call once when the app starts; returns a stop function. */
export function startActivity(): () => void {
  if (!api.isTauri()) return () => {};
  const stopListening = api.onProjectLogChanged((path) => {
    if (useProjects.getState().projects.some((p) => p.path === path)) reloadLog(path);
  });
  syncProjects();
  const stopSync = useProjects.subscribe(syncProjects);
  return () => {
    stopSync();
    stopListening.then((stop) => stop());
  };
}
