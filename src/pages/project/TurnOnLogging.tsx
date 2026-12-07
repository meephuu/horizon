// The offer to log Claude's sessions in a project that doesn't yet (Overview's Claude card, Activity's side panel).
// Without the hooks Horizon can't tell Claude's roadmap changes from yours, so they're all credited to you.
import { useState } from "react";
import type { Project } from "@/lib/projects/model";
import { setClaudeHooks } from "@/store/claude";

export function TurnOnLogging({ project }: { project: Project }) {
  const [busy, setBusy] = useState(false);
  // The switch writes project.json, so it needs a readable one (as in the Start Claude menu).
  const canSet = project.problem === null || project.problem.kind === "missing-roadmap" || project.problem.kind === "roadmap-error";
  return (
    <button
      type="button"
      disabled={busy || !canSet}
      onClick={async () => {
        setBusy(true);
        await setClaudeHooks(project.path, true);
        setBusy(false);
      }}
      className="inline-flex h-6 flex-none items-center rounded-xs border border-border-strong px-2 text-2xs text-muted-foreground enabled:hover:bg-muted enabled:hover:text-foreground disabled:opacity-50"
    >
      {busy ? "Turning on…" : "Turn on"}
    </button>
  );
}
