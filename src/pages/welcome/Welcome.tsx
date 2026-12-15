// Welcome / first launch (docs/SPEC.md → 5.1). Decided 2026-12-15: its own centred page in place of the Dashboard while
// no projects are listed (no greeting, no empty cards), with the glowing logo, one line on what Horizon does, the
// Claude check (what Horizon opens, see claudeCheck.ts) and "Add your first project".
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CircleAlert, CircleDashed, FolderPlus, RotateCw } from "lucide-react";
import logo from "@/assets/horizon-logo-glow.svg";
import { Button } from "@/components/ui/button";
import * as api from "@/lib/projects/api";
import { checkReady, checkRows, type CheckState } from "@/lib/projects/claudeCheck";
import { CLAUDE_APP_MENU_LABEL } from "@/lib/projects/model";
import { cn } from "@/lib/utils";
import { useClaudeApp } from "@/store/claude";
import { useNav } from "@/store/nav";
import { useProjects } from "@/store/projects";

const STATE_ICON: Record<CheckState, typeof CheckCircle2> = { ok: CheckCircle2, missing: CircleAlert, optional: CircleDashed };
const STATE_COLOR: Record<CheckState, string> = { ok: "text-foreground", missing: "text-gold", optional: "text-subtle" };

function ClaudeCheckCard() {
  const app = useClaudeApp();
  const go = useNav((s) => s.go);
  const [check, setCheck] = useState<api.ClaudeCheck | null>(null);
  const [checking, setChecking] = useState(false);

  const run = useCallback(async () => {
    setChecking(true);
    try {
      setCheck(await api.claudeCheck());
    } finally {
      setChecking(false);
    }
  }, []);
  useEffect(() => {
    run();
  }, [run]);

  const rows = check ? checkRows(check, app) : null;
  const ready = rows ? checkReady(rows, app) : null;
  const where = CLAUDE_APP_MENU_LABEL[app];

  return (
    <section className="card mt-8 w-full max-w-[460px] p-4 text-left" aria-labelledby="claude-check-title" aria-busy={checking}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="claude-check-title" className="text-sm font-semibold">
            Claude Code
          </h2>
          <p className="mt-0.5 text-2xs text-subtle">
            {!rows
              ? "Checking…"
              : ready === null
                ? `Claude opens in the ${where}. Horizon can't check that app, so it's assumed to be there.`
                : ready
                  ? `Ready. Claude opens in ${where}.`
                  : `Claude opens in ${where}, but something it needs is missing.`}{" "}
            <button type="button" className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline" onClick={() => go("settings")}>
              Change in Settings
            </button>
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Check again" title="Check again" disabled={checking} onClick={run}>
          <RotateCw className={cn(checking && "animate-spin")} strokeWidth={1.75} />
        </Button>
      </div>
      <ul className="mt-3 space-y-1.5">
        {(rows ?? []).map((r) => {
          const Icon = STATE_ICON[r.state];
          return (
            <li key={r.label} className="flex items-start gap-2.5 rounded-sm bg-muted px-2.5 py-2">
              <Icon className={cn("mt-px size-3.5 flex-none", STATE_COLOR[r.state])} strokeWidth={1.75} />
              <div className="min-w-0">
                <p className={cn("text-xs", r.state === "optional" ? "text-muted-foreground" : "text-foreground")}>{r.label}</p>
                <p className="mt-0.5 text-2xs text-subtle">{r.detail}</p>
              </div>
            </li>
          );
        })}
        {!rows && <li className="h-[142px] rounded-sm bg-muted" />}
      </ul>
    </section>
  );
}

export function Welcome() {
  const addFromPicker = useProjects((s) => s.addFromPicker);
  return (
    <div className="flex min-h-full flex-col items-center justify-center px-6 py-12 text-center">
      <img src={logo} alt="" className="h-[110px] w-[200px] object-cover" />
      <h1 className="mt-4">Welcome to Horizon</h1>
      <p className="mt-1.5 max-w-[560px] text-sm text-muted-foreground">
        Plan each project as milestones and tasks, and see what you and Claude Code get done.
      </p>
      <Button variant="sunset" className="mt-6 h-9 px-4" onClick={addFromPicker}>
        <FolderPlus strokeWidth={1.75} />
        Add your first project
      </Button>
      <p className="mt-2.5 max-w-[400px] text-2xs text-subtle">
        Any folder works: code, uni work or a creative project. Its roadmap lives in a{" "}
        <span className="font-mono text-muted-foreground">.horizon</span> folder inside it.
      </p>
      <ClaudeCheckCard />
    </div>
  );
}
