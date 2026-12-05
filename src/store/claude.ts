// Claude Code, part 3a (docs/SPEC.md → 4.1, 4.2): the CLAUDE.md rule switch, where Claude opens,
// and opening it. Problems show as the project page's banner.
import * as api from "@/lib/projects/api";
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

/** The "Keep Claude rules in CLAUDE.md" switch: updates CLAUDE.md, then `claude.rule` in project.json. */
export async function setClaudeRules(path: string, on: boolean): Promise<void> {
  try {
    await syncRules(path, on);
    const files = await api.readProject(path);
    if (files.projectJson === null) throw new Error("project.json is missing.");
    // Only `claude.rule` changes; every other field in the file stays as it is.
    const raw = JSON.parse(files.projectJson) as Record<string, unknown>;
    const claude = raw.claude && typeof raw.claude === "object" ? (raw.claude as Record<string, unknown>) : {};
    raw.claude = { ...claude, rule: on };
    await api.writeProjectJson(path, JSON.stringify(raw, null, 2) + "\n", files.projectJson);

    const project = useProjects.getState().projects.find((p) => p.path === path);
    if (project) useProjects.getState().replaceProject({ ...project, meta: { ...project.meta, claude: { ...project.meta.claude, rule: on } } });
    useEditor.getState().dismissNotice(path);
  } catch (e) {
    showError(path, `Couldn't ${on ? "add the Claude rules to" : "remove the Claude rules from"} CLAUDE.md: ${message(e)}`);
  }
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
