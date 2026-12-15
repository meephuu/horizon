// Git reads for the Overview and Activity tabs: once now, every 30 s and when the window gets focus.
// Git runs off the main thread and can take seconds in a big repo, so:
// - a run never starts while the last one is still going (no pile-up of git processes), and
// - after `stop()` (page left, project changed) a late answer is dropped, so it can't land on another project.

export const GIT_REFRESH_MS = 30_000;

/** Starts refreshing; returns the stop function (use it as an effect's cleanup). */
export function refreshGit<T>(read: () => Promise<T>, onData: (data: T) => void, onError: (e: unknown) => void): () => void {
  let live = true;
  let busy = false;
  const run = async () => {
    if (busy || !live) return;
    busy = true;
    try {
      const data = await read();
      if (live) onData(data);
    } catch (e) {
      if (live) onError(e);
    } finally {
      busy = false;
    }
  };
  run();
  const id = setInterval(run, GIT_REFRESH_MS);
  window.addEventListener("focus", run);
  return () => {
    live = false;
    clearInterval(id);
    window.removeEventListener("focus", run);
  };
}
