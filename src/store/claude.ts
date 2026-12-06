// Claude Code (docs/SPEC.md → 4): the CLAUDE.md rule switch (4.1), where Claude opens and opening it (4.2),
// and the hooks that log Claude's sessions (4.3). Problems show as the project page's banner.
import * as api from "@/lib/projects/api";
import { withHooks } from "@/lib/projects/claudeHooks";
import { withRules } from "@/lib/projects/claudeRules";
import { claudeAppOf, type ClaudeApp, type Config } from "@/lib/projects/model";
import { useEditor } from "./editor";
import { useProjects } from "./projects";

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const showError = (path: string, text: string) => useEditor.getState().showNotice(path, { kind: "error", text });

/** Puts the rule block in CLAUDE.md (or brings it up to date), or takes it out. Throws with a readable message. */
async function syncRules(path: string, on: boolean) {
  const current = await api.readClaudeMd(path);
  const result = withRules(current, on);
  if (!result.ok) throw new Error(result.error);
  if (result.text !== current) await api.writeClaudeMd(path, result.text, current);
}

/** Puts Horizon's hooks in .claude/settings.local.json (pointing at this horizon.exe), or takes them out. Throws with a readable message. */
async function syncHooks(path: string, on: boolean) {
  const current = await api.readClaudeSettings(path);
  const result = withHooks(current, on ? await api.horizonExe() : null);
  if (!result.ok) throw new Error(result.error);
  if (result.text !== current) await api.writeClaudeSettings(path, result.text, current);
}

/** Sets one `claude.*` switch in project.json. Only that key changes; every other field in the file stays as it is. */
async function saveClaudeSwitch(path: string, key: "rule" | "hooks", on: boolean) {
  const files = await api.readProject(path);
  if (files.projectJson === null) throw new Error("project.json is missing.");
  const raw = JSON.parse(files.projectJson) as Record<string, unknown>;
  const claude = raw.claude && typeof raw.claude === "object" ? (raw.claude as Record<string, unknown>) : {};
  raw.claude = { ...claude, [key]: on };
  await api.writeProjectJson(path, JSON.stringify(raw, null, 2) + "\n", files.projectJson);

  const project = useProjects.getState().projects.find((p) => p.path === path);
  if (project) useProjects.getState().replaceProject({ ...project, meta: { ...project.meta, claude: { ...project.meta.claude, [key]: on } } });
  useEditor.getState().dismissNotice(path);
}

/** The "Keep Claude rules in CLAUDE.md" switch: updates CLAUDE.md, then `claude.rule` in project.json. */
export async function setClaudeRules(path: string, on: boolean): Promise<void> {
  try {
    await syncRules(path, on);
    await saveClaudeSwitch(path, "rule", on);
  } catch (e) {
    showError(path, `Couldn't ${on ? "add the Claude rules to" : "remove the Claude rules from"} CLAUDE.md: ${message(e)}`);
  }
}

/**
 * The "Log Claude's sessions" switch: Horizon's hooks in .claude/settings.local.json, then `claude.hooks` in project.json.
 * Turning it on also makes git ignore `.horizon/log.jsonl` (decided 2026-12-06). Turning it off keeps the log.
 */
export async function setClaudeHooks(path: string, on: boolean): Promise<void> {
  try {
    if (on) await api.ignoreClaudeLog(path);
    await syncHooks(path, on);
    await saveClaudeSwitch(path, "hooks", on);
  } catch (e) {
    showError(path, `Couldn't ${on ? "add Horizon's hooks to" : "remove Horizon's hooks from"} .claude/settings.local.json: ${message(e)}`);
  }
}

/**
 * Once per start: points every project's hooks at this horizon.exe, since it can move (an update, a dev build).
 * Quiet on purpose: a problem shows up again, with its message, the next time Claude is opened for that project.
 */
let hookPathsFixed = false;
export async function fixHookPaths(): Promise<void> {
  // React runs start-up effects twice in development; two fixes at once would trip over each other.
  if (hookPathsFixed || useProjects.getState().status !== "ready") return;
  hookPathsFixed = true;
  const { projects } = useProjects.getState();
  await Promise.all(
    projects
      .filter((p) => p.meta.claude.hooks && p.problem?.kind !== "missing-folder")
      .map((p) => syncHooks(p.path, true).catch((e) => console.warn(`Hooks for ${p.path}: ${message(e)}`))),
  );
}

/** Where Claude opens, for every project. Saved in config.json. */
export async function setClaudeApp(app: ClaudeApp): Promise<void> {
  const { config } = useProjects.getState();
  const next: Config = { ...config, settings: { ...config.settings, claudeApp: app } };
  await api.writeConfig(next);
  useProjects.setState({ config: next });
}

export const useClaudeApp = () => useProjects((s) => claudeAppOf(s.config));

/**
 * Opens Claude Code for the project in the chosen app, never with a prompt typed in.
 * With `prompt`, it's copied to the clipboard first. Resolves to the error message, or null when Claude was opened.
 */
export async function openClaude(path: string, prompt?: string): Promise<string | null> {
  const project = useProjects.getState().projects.find((p) => p.path === path);
  const app = claudeAppOf(useProjects.getState().config);
  // While the rule is on, make sure Claude finds it current (it may have been deleted or be from an older Horizon).
  if (project?.meta.claude.rule) {
    try {
      await syncRules(path, true);
    } catch (e) {
      showError(path, `Claude opened, but CLAUDE.md couldn't be updated: ${message(e)}`);
    }
  }
  if (project?.meta.claude.hooks) {
    try {
      await syncHooks(path, true);
    } catch (e) {
      showError(path, `Claude opened, but its sessions won't be logged: ${message(e)}`);
    }
  }
  try {
    if (prompt !== undefined) await navigator.clipboard.writeText(prompt);
    await api.openClaude(path, app);
    return null;
  } catch (e) {
    showError(path, message(e));
    return message(e);
  }
}

export async function openInEditor(path: string): Promise<void> {
  try {
    await api.openInVscode(path);
  } catch (e) {
    showError(path, message(e));
  }
}
