// The Welcome page's Claude check, as rows (docs/SPEC.md → 5.1). Decided 2026-12-15: check what Horizon actually opens.
// What counts as missing depends on where Claude opens (Settings → Claude Code): VS Code needs VS Code and the
// Claude Code extension; Terminal needs the `claude` command; the desktop app can't be checked from here.
import type { ClaudeCheck } from "./api";
import type { ClaudeApp } from "./model";

export type CheckState = "ok" | "missing" | "optional";

export interface CheckRow {
  label: string;
  state: CheckState;
  detail: string;
}

export function checkRows(check: ClaudeCheck, app: ClaudeApp): CheckRow[] {
  const needs = (what: ClaudeApp) => app === what;
  return [
    check.vscode
      ? { label: "VS Code", state: "ok", detail: "Found" }
      : needs("vscode")
        ? { label: "VS Code", state: "missing", detail: "Not found. Install it from code.visualstudio.com, or pick another app in Settings." }
        : { label: "VS Code", state: "optional", detail: "Not found · not needed for your choice" },
    check.extension
      ? { label: "Claude Code extension", state: "ok", detail: `v${check.extension}` }
      : needs("vscode")
        ? { label: "Claude Code extension", state: "missing", detail: "Not installed. In VS Code, open Extensions and search for “Claude Code”." }
        : { label: "Claude Code extension", state: "optional", detail: "Not installed · not needed for your choice" },
    check.cli
      ? { label: "claude command", state: "ok", detail: check.cliVersion ? `v${check.cliVersion}` : "Found" }
      : needs("terminal")
        ? { label: "claude command", state: "missing", detail: "Not found. Install Claude Code's command line tool, then check again." }
        : { label: "claude command", state: "optional", detail: "Not found · only needed to open Claude in a terminal" },
  ];
}

/** Whether everything the chosen app needs was found. `null` for the desktop app, which can't be checked. */
export function checkReady(rows: CheckRow[], app: ClaudeApp): boolean | null {
  if (app === "desktop") return null;
  return !rows.some((r) => r.state === "missing");
}
