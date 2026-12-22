// The Ctrl+K palette's commands (docs/SPEC.md → 5.8): which ones there are and which match what you typed. What each
// one does is in src/components/SearchDialog.tsx.
import type { Project } from "./model";
import { matches } from "./search";

export type CommandId =
  | "claude"
  | "new-task"
  | "list"
  | "board"
  | "timeline"
  | "notes"
  | "overview"
  | "activity"
  | "project-settings"
  | "draft"
  | "editor"
  | "folder"
  | "go-dashboard"
  | "go-my-tasks"
  | "go-activity"
  | "go-settings"
  | "add-project";

export interface Command {
  id: CommandId;
  label: string;
  /** Other words that find it. */
  words: string;
  /** The project it's about; missing for the app-wide ones. */
  project?: Project;
}

type Def = { id: CommandId; label: string; words: string; needs?: "roadmap" | "tasks" };

/** For the project you're in. `needs`: only with a roadmap that can be read, or also changed. */
const PROJECT_COMMANDS: Def[] = [
  { id: "claude", label: "Start Claude", words: "open claude code session" },
  { id: "new-task", label: "New task", words: "add create task", needs: "tasks" },
  { id: "overview", label: "Show Overview", words: "tab open go" },
  { id: "list", label: "Show Roadmap list", words: "tab view open go tasks milestones", needs: "roadmap" },
  { id: "board", label: "Show Board", words: "tab view open go roadmap kanban columns", needs: "roadmap" },
  { id: "timeline", label: "Show Timeline", words: "tab view open go roadmap gantt dates milestones", needs: "roadmap" },
  { id: "notes", label: "Show Notes", words: "tab open go new write note decision log" },
  { id: "activity", label: "Show project Activity", words: "tab open go timeline sessions commits" },
  { id: "project-settings", label: "Show project Settings", words: "tab open go rename colour color" },
  { id: "draft", label: "Draft a roadmap with Claude", words: "generate plan milestones prompt", needs: "tasks" },
  { id: "editor", label: "Open in VS Code", words: "editor code folder" },
  { id: "folder", label: "Open folder", words: "file explorer show files" },
];

const APP_COMMANDS: Def[] = [
  { id: "go-dashboard", label: "Go to Dashboard", words: "open home page" },
  { id: "go-my-tasks", label: "Go to My tasks", words: "open page todo" },
  { id: "go-activity", label: "Go to Activity", words: "open page timeline" },
  { id: "go-settings", label: "Go to Settings", words: "open page preferences" },
  { id: "add-project", label: "Add project", words: "new create folder" },
];

export interface CommandContext {
  /** The project page that's open, if any. */
  current?: Project;
  projects: Project[];
  /** Whether its roadmap.md can be changed (it has a milestone and no errors). */
  canEdit: (p: Project) => boolean;
}

const usable = (p: Project) => p.problem?.kind !== "missing-folder";
const fits = (d: Def, p: Project, canEdit: CommandContext["canEdit"]) => {
  if (d.id === "project-settings" || d.id === "overview") return true;
  if (!usable(p)) return false;
  if (d.needs === "roadmap") return p.roadmap !== null;
  if (d.id === "draft") return p.roadmap !== null;
  return d.needs !== "tasks" || canEdit(p);
};

/**
 * Commands for a query. With nothing typed: everything for the open project, then the app-wide ones. With a query:
 * the ones where every word matches the label, the project's name or a related word, and Start Claude for the other
 * projects too ("claude cluery"). The open project comes first; labels that contain every word come before ones
 * found by a related word.
 */
export function findCommands(query: string, { current, projects, canEdit }: CommandContext, max = 6): Command[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const mine: Command[] = current ? PROJECT_COMMANDS.filter((d) => fits(d, current, canEdit)).map((d) => ({ ...d, project: current })) : [];
  const app: Command[] = APP_COMMANDS.map((d) => ({ ...d }));
  if (!words.length) return [...mine, ...app];

  const claude = PROJECT_COMMANDS[0];
  const others: Command[] = projects
    .filter((p) => p !== current && p.meta.status !== "archived" && usable(p))
    .map((p) => ({ ...claude, project: p }));
  const named = (c: Command) => `${c.label} ${c.project?.meta.name ?? ""}`;
  const found = [...mine, ...app, ...others].filter((c) => matches(`${named(c)} ${c.words}`, words));
  // A project's name alone finds the project itself, not everything you can do in it.
  const useful = found.filter((c) => !c.project || !matches(c.project.meta.name, words));
  return useful.sort((a, b) => Number(!matches(named(a), words)) - Number(!matches(named(b), words))).slice(0, max);
}
