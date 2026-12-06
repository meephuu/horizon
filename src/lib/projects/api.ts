// Calls into the Rust side (src-tauri/src/files.rs).
import { invoke, isTauri } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type { ClaudeApp, Config, ProjectFiles } from "./model";
import type { WriteOutcome } from "./save";

export { isTauri };

export const readConfig = () => invoke<string | null>("read_config");
export const writeConfig = (config: Config) => invoke<void>("write_config", { text: JSON.stringify(config, null, 2) + "\n" });
export const readProject = (path: string) => invoke<ProjectFiles>("read_project", { path });
/** Saves roadmap.md only if it still has the text `expected` (see files.rs). */
export const writeRoadmap = (path: string, text: string, expected: string) =>
  invoke<WriteOutcome>("write_roadmap", { path, text, expected });
export const createProject = (path: string, projectJson: string, roadmap: string) =>
  invoke<void>("create_project", { path, projectJson, roadmap });

/** Saves project.json only if it still has the text `expected`. */
export const writeProjectJson = (path: string, text: string, expected: string) =>
  invoke<void>("write_project_json", { path, text, expected });

// Claude (src-tauri/src/claude.rs)
export const readClaudeMd = (path: string) => invoke<string | null>("read_claude_md", { path });
/** `text: null` deletes the file. Fails if the file no longer has the text `expected`. */
export const writeClaudeMd = (path: string, text: string | null, expected: string | null) =>
  invoke<void>("write_claude_md", { path, text, expected });
export const openInVscode = (path: string) => invoke<void>("open_in_vscode", { path });
export const openClaude = (path: string, app: ClaudeApp) => invoke<void>("open_claude", { path, app });
export const readClaudeSettings = (path: string) => invoke<string | null>("read_claude_settings", { path });
/** `text: null` deletes `.claude/settings.local.json`. Fails if the file no longer has the text `expected`. */
export const writeClaudeSettings = (path: string, text: string | null, expected: string | null) =>
  invoke<void>("write_claude_settings", { path, text, expected });
/** This running horizon.exe, with forward slashes. */
export const horizonExe = () => invoke<string>("horizon_exe");
/** Creates `.horizon/.gitignore` listing log.jsonl, unless there already is one (src-tauri/src/hook.rs). */
export const ignoreClaudeLog = (path: string) => invoke<void>("ignore_claude_log", { path });

/** Native folder picker. `null` when cancelled. */
export async function pickFolder(): Promise<string | null> {
  const picked = await open({ directory: true, multiple: false, title: "Add a project folder" });
  return typeof picked === "string" ? picked : null;
}
