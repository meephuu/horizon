// Calls into the Rust side (src-tauri/src/files.rs).
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import type { ClaudeApp, Config, ProjectFiles } from "./model";
import type { WriteOutcome } from "./save";
import type { Commit } from "./timeline";

export { isTauri };

export const readConfig = () => invoke<string | null>("read_config");
export const writeConfig = (config: Config) => invoke<void>("write_config", { text: JSON.stringify(config, null, 2) + "\n" });
export const readProject = (path: string) => invoke<ProjectFiles>("read_project", { path });
/** Saves roadmap.md only if it still has the text `expected` (see files.rs). */
export const writeRoadmap = (path: string, text: string, expected: string) =>
  invoke<WriteOutcome>("write_roadmap", { path, text, expected });
export const createProject = (path: string, projectJson: string, roadmap: string) =>
  invoke<void>("create_project", { path, projectJson, roadmap });

/** What the Add Project modal shows about a picked folder (src-tauri/src/inspect.rs). */
export interface FolderInfo {
  exists: boolean;
  /** `.horizon/project.json` is already there. */
  hasHorizon: boolean;
  isGit: boolean;
  /** e.g. ["Node", "Rust"], each once. */
  stack: string[];
  /** TODO.md / ROADMAP.md in the folder itself, with their text. */
  importFiles: { name: string; text: string }[];
}
export const inspectFolder = (path: string) => invoke<FolderInfo>("inspect_folder", { path });

/** Saves project.json only if it still has the text `expected`. */
export const writeProjectJson = (path: string, text: string, expected: string) =>
  invoke<void>("write_project_json", { path, text, expected });

// Project Settings (files.rs, claude.rs)
export interface HorizonFile {
  name: string;
  /** null when the file doesn't exist. */
  bytes: number | null;
}
export const horizonFiles = (path: string) => invoke<HorizonFile[]>("horizon_files", { path });
/** Opens the project folder in File Explorer. */
export const showFolder = (path: string) => invoke<void>("show_folder", { path });
/** Opens `.horizon/<name>` in VS Code. */
export const openHorizonFile = (path: string, name: string) => invoke<void>("open_horizon_file", { path, name });
/** Moves the project's `.horizon/` folder to the Recycle Bin. */
export const trashHorizonData = (path: string) => invoke<void>("trash_horizon_data", { path });

/** `.horizon/notes.md`, or null when there's none. */
export const readNotes = (path: string) => invoke<string | null>("read_notes", { path });
/** Saves notes.md only if it still has the text `expected` (null: there's still no file). */
export const writeNotes = (path: string, text: string, expected: string | null) => invoke<void>("write_notes", { path, text, expected });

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
/** Horizon's Claude skill, `~/.claude/skills/horizon/SKILL.md`: where it is, and its text (null when there's none). */
export const readClaudeSkill = () => invoke<{ path: string; text: string | null }>("read_claude_skill");
/** `text: null` removes it. `recycle`: the copy that's there now goes to the Recycle Bin. Fails if it isn't `expected` any more. */
export const writeClaudeSkill = (text: string | null, expected: string | null, recycle: boolean) =>
  invoke<void>("write_claude_skill", { text, expected, recycle });
/** This running horizon.exe, with forward slashes. */
export const horizonExe = () => invoke<string>("horizon_exe");
/** The Welcome page's Claude check (src-tauri/src/check.rs). Never fails. */
export interface ClaudeCheck {
  /** Code.exe, when found. */
  vscode: string | null;
  /** The newest Claude Code extension in ~/.vscode/extensions, e.g. "2.1.346". */
  extension: string | null;
  /** Where the `claude` command is. */
  cli: string | null;
  /** What `claude --version` printed first; null when it didn't answer. */
  cliVersion: string | null;
}
export const claudeCheck = () => invoke<ClaudeCheck>("claude_check");
/** Where VS Code's Code.exe was found, or null (shown in Settings). */
export const vscodePath = () => invoke<string | null>("vscode_path");
/** Creates `.horizon/.gitignore` listing log.jsonl, unless there already is one (src-tauri/src/hook.rs). */
export const ignoreClaudeLog = (path: string) => invoke<void>("ignore_claude_log", { path });

// Live updates and the activity log (src-tauri/src/watch.rs)
/** Watches these projects' `.horizon/` folders (replaces the previous list). */
export const watchProjects = (paths: string[]) => invoke<void>("watch_projects", { paths });
/** Called with a project's path when its roadmap.md or project.json changed on disk. Resolves to a stop function. */
export const onProjectFilesChanged = (fn: (path: string) => void) => listen<string>("project-files-changed", (e) => fn(e.payload));
/** Called with a project's path when its `.horizon/log.jsonl` changed (a hook or Horizon wrote to it). */
export const onProjectLogChanged = (fn: (path: string) => void) => listen<string>("project-log-changed", (e) => fn(e.payload));
/** Called with a project's path when its notes.md changed on disk. */
export const onProjectNotesChanged = (fn: (path: string) => void) => listen<string>("project-notes-changed", (e) => fn(e.payload));
export const appendLog = (path: string, lines: string[]) => invoke<void>("append_log", { path, lines });
/** The last `maxBytes` of `.horizon/log.jsonl` (whole lines), or "" when there's no log. */
export const readLog = (path: string, maxBytes: number) => invoke<string>("read_log", { path, maxBytes });

// Git, read-only (src-tauri/src/git.rs)
export interface GitLog {
  isRepo: boolean;
  branch: string | null;
  commits: Commit[];
  /** With `sinceMs`: whether there are commits before it. Without: whether there are more than `max`. */
  hasOlder: boolean;
}
/**
 * Commits on the current branch since `sinceMs` (all when null), newest first. Never fails: "not a repo" is an answer.
 * `stats` fills in files / added / removed (slow the first time in a big repo; cached after); without it they're 0.
 */
export const gitLog = (path: string, sinceMs: number | null, max: number, stats = false) =>
  invoke<GitLog>("git_log", { path, sinceMs, max, stats });
export interface GitStatus {
  isRepo: boolean;
  /** null when HEAD is detached. */
  branch: string | null;
  /** The branch it tracks, e.g. "origin/main". */
  upstream: string | null;
  /** Commits not pushed / not pulled yet (as of the last fetch; Horizon never fetches). */
  ahead: number;
  behind: number;
  /** Changed, staged, untracked and conflicted files. */
  changes: number;
}
export const gitStatus = (path: string) => invoke<GitStatus>("git_status", { path });
/** Whether git ignores `file` (relative to the project); null when it isn't a repo. Tracked files count as not ignored. */
export const gitIgnores = (path: string, file: string) => invoke<boolean | null>("git_ignores", { path, file });

/**
 * For checking the app by automation, which can't drive the Windows folder picker: in `pnpm tauri dev` only,
 * `VITE_PICK_FOLDER=C:/a|C:/b` answers the picker with these folders in turn (a release build ignores it).
 */
const devPicks: string[] = import.meta.env.DEV ? String(import.meta.env.VITE_PICK_FOLDER ?? "").split("|").filter(Boolean) : [];
let devPickNext = 0;

/** Native folder picker. `null` when cancelled. */
export async function pickFolder(title = "Add a project folder"): Promise<string | null> {
  if (devPicks.length) return devPicks[devPickNext++ % devPicks.length];
  const picked = await open({ directory: true, multiple: false, title });
  return typeof picked === "string" ? picked : null;
}
