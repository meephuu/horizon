// Projects: `.horizon/project.json` (docs/SPEC.md → 3.1) and the global config (3.2).
import { parseRoadmap, type Issue, type Roadmap } from "@/lib/roadmap";

/** The five named colours offered first. */
export const PROJECT_COLORS = ["ember", "crimson", "gold", "core", "wine"] as const;
export type PresetColor = (typeof PROJECT_COLORS)[number];
/** A colour from the custom picker, saved as `#RRGGBB` (added 2026-12-15). */
export type HexColor = `#${string}`;
/** A named colour or a custom one. */
export type ProjectColor = PresetColor | HexColor;
export const PROJECT_TYPES = ["code", "uni", "creative"] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];
export const PROJECT_STATUSES = ["active", "paused", "done", "archived"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const COLOR_HEX: Record<PresetColor, string> = {
  gold: "#FFC174",
  ember: "#E16235",
  crimson: "#A12032",
  wine: "#7A1240",
  core: "#FFF6EA",
};

/** Folder-icon fill: the project colour, faint. */
export const COLOR_FILL: Record<PresetColor, string> = {
  gold: "rgba(255,193,116,.25)",
  ember: "rgba(225,98,53,.25)",
  crimson: "rgba(161,32,50,.3)",
  wine: "rgba(122,18,64,.4)",
  core: "rgba(255,246,234,.18)",
};

export const isPresetColor = (c: string): c is PresetColor => (PROJECT_COLORS as readonly string[]).includes(c);
export const isHexColor = (c: unknown): c is HexColor => typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c);

/** The colour to draw: a named colour's hex, or the custom one as `#RRGGBB` (upper case). */
export const colorHex = (c: ProjectColor): string => (isPresetColor(c) ? COLOR_HEX[c] : c.toUpperCase());

/** The faint folder-icon fill for a colour: the named ones are hand-tuned; a custom colour gets 25%. */
export function colorFill(c: ProjectColor): string {
  if (isPresetColor(c)) return COLOR_FILL[c];
  const n = parseInt(c.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},.25)`;
}

/** A readable name: the named colour, or the hex value. */
export const colorName = (c: ProjectColor): string => (isPresetColor(c) ? c : c.toUpperCase());

export const TYPE_LABEL: Record<ProjectType, string> = { code: "Code", uni: "Uni", creative: "Creative" };

export interface ProjectMeta {
  version: number;
  id: string;
  name: string;
  description?: string;
  color: ProjectColor;
  type: ProjectType;
  status: ProjectStatus;
  deadline?: string;
  createdAt: string;
  claude: { rule: boolean; hooks: boolean };
}

export interface ConfigProject {
  path: string;
  pinned: boolean;
  order: number;
}

/** Where Start Claude opens Claude Code (docs/SPEC.md → 4.2). App-wide, in `config.settings.claudeApp`. */
export const CLAUDE_APPS = ["vscode", "desktop", "terminal"] as const;
export type ClaudeApp = (typeof CLAUDE_APPS)[number];
export const CLAUDE_APP_LABEL: Record<ClaudeApp, string> = { vscode: "VS Code", desktop: "Claude", terminal: "Terminal" };
export const CLAUDE_APP_MENU_LABEL: Record<ClaudeApp, string> = { vscode: "VS Code", desktop: "Claude desktop app", terminal: "Terminal" };

export const claudeAppOf = (config: Config): ClaudeApp => pick(CLAUDE_APPS, config.settings?.claudeApp, "vscode");

/** Your prompt template (docs/SPEC.md → 5.7), in `config.settings.promptTemplate`. Undefined: the default. */
export const promptTemplateOf = (config: Config): string | undefined =>
  typeof config.settings?.promptTemplate === "string" ? config.settings.promptTemplate : undefined;

/** `%APPDATA%/Horizon/config.json`. Fields Horizon doesn't know yet are kept when it's written back. */
export interface Config {
  projects: ConfigProject[];
  settings?: Record<string, unknown>;
  [key: string]: unknown;
}

/** What `read_project` returns. */
export interface ProjectFiles {
  folderExists: boolean;
  projectJson: string | null;
  roadmap: string | null;
  roadmapModified: number | null;
}

/** Why a project can't be shown normally. `null` when it's fine. */
export type ProjectProblem =
  | { kind: "missing-folder" }
  | { kind: "not-set-up" }
  | { kind: "bad-project-json"; message: string }
  | { kind: "missing-roadmap" }
  | { kind: "roadmap-error"; issue: Issue }
  | { kind: "read-failed"; message: string };

export interface Project {
  /** Folder path as stored in config.json (forward slashes). */
  path: string;
  meta: ProjectMeta;
  /** Parsed roadmap, or null when roadmap.md is missing or unreadable. */
  roadmap: Roadmap | null;
  /** roadmap.md exactly as last read or written. A save only goes ahead if the file still has this text. */
  roadmapText: string | null;
  /** When roadmap.md was last saved (ms). Stands in for "last active" until log.jsonl exists. */
  roadmapModified: number | null;
  problem: ProjectProblem | null;
}

// ── Paths ──────────────────────────────────────────────────────────────────

/** Forward slashes, no trailing slash: `D:\Work\x\` → `D:/Work/x`. */
export function normalizePath(p: string): string {
  const s = p.replace(/\\/g, "/").replace(/\/+$/, "");
  return /^[A-Za-z]:$/.test(s) ? `${s}/` : s;
}

/** Windows paths ignore case. */
export const samePath = (a: string, b: string) => normalizePath(a).toLowerCase() === normalizePath(b).toLowerCase();

/**
 * Every project path in its new order after the ones in `moved` (some of them, e.g. without the archived ones) were
 * put in that order. Paths not in `moved` keep their place in the list.
 */
export function reorderPaths(all: string[], moved: string[]): string[] {
  const next = moved.filter((p) => all.includes(p));
  const places = new Set(next);
  return all.map((p) => (places.has(p) ? next.shift()! : p));
}

export function folderName(p: string): string {
  const parts = normalizePath(p).split("/").filter(Boolean);
  return parts[parts.length - 1] ?? p;
}

// ── project.json ───────────────────────────────────────────────────────────

const pick = <T extends string>(allowed: readonly T[], v: unknown, fallback: T): T =>
  typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

/** Reads project.json. Missing or unknown fields fall back to defaults; broken JSON throws. */
export function parseProjectMeta(text: string, path: string): ProjectMeta {
  const raw: unknown = JSON.parse(text);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("project.json must be a JSON object.");
  const o = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);
  const claude = (o.claude ?? {}) as Record<string, unknown>;
  return {
    ...o,
    version: typeof o.version === "number" ? o.version : 1,
    id: str(o.id) ?? path,
    name: str(o.name) ?? folderName(path),
    description: str(o.description),
    color: isHexColor(o.color) ? (o.color.toUpperCase() as HexColor) : pick(PROJECT_COLORS, o.color, "ember"),
    type: pick(PROJECT_TYPES, o.type, "code"),
    status: pick(PROJECT_STATUSES, o.status, "active"),
    deadline: str(o.deadline),
    createdAt: str(o.createdAt) ?? new Date(0).toISOString(),
    claude: { rule: claude.rule === true, hooks: claude.hooks === true },
  };
}

/** What project Settings (and the Claude switches) change. `undefined` takes an optional field out. */
export type MetaChanges = Partial<Pick<ProjectMeta, "name" | "description" | "type" | "color" | "status" | "deadline">> & {
  claude?: Partial<ProjectMeta["claude"]>;
};

/**
 * project.json with some fields changed. Every other field, Horizon's or not, stays as it is, in its place;
 * `claude` is merged key by key. CRLF files stay CRLF. Throws on broken JSON.
 */
export function editProjectJson(text: string, changes: MetaChanges): string {
  const raw: unknown = JSON.parse(text);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("project.json must be a JSON object.");
  const o = raw as Record<string, unknown>;
  for (const [key, value] of Object.entries(changes)) {
    if (key === "claude") {
      const claude = o.claude && typeof o.claude === "object" && !Array.isArray(o.claude) ? (o.claude as Record<string, unknown>) : {};
      o.claude = { ...claude, ...(value as object) };
    } else if (value === undefined) delete o[key];
    else o[key] = value;
  }
  const out = JSON.stringify(o, null, 2) + "\n";
  return text.includes("\r\n") ? out.replace(/\n/g, "\r\n") : out;
}

/** Builds a Project from the files on disk. Never throws. */
export function loadProject(path: string, files: ProjectFiles): Project {
  const fallback: ProjectMeta = {
    version: 1,
    id: path,
    name: folderName(path),
    color: "ember",
    type: "code",
    status: "active",
    createdAt: new Date(0).toISOString(),
    claude: { rule: false, hooks: false },
  };
  const base = { path, meta: fallback, roadmap: null, roadmapText: files.roadmap, roadmapModified: files.roadmapModified };
  if (!files.folderExists) return { ...base, problem: { kind: "missing-folder" } };
  if (files.projectJson === null) return { ...base, problem: { kind: "not-set-up" } };

  let meta: ProjectMeta;
  try {
    meta = parseProjectMeta(files.projectJson, path);
  } catch (e) {
    return { ...base, problem: { kind: "bad-project-json", message: e instanceof Error ? e.message : String(e) } };
  }
  if (files.roadmap === null) return { ...base, meta, problem: { kind: "missing-roadmap" } };

  return withRoadmapText({ ...base, meta, problem: null }, files.roadmap, files.roadmapModified);
}

/** The project with a new roadmap.md text (after a save): parsed again, so every line has its new source. */
export function withRoadmapText(project: Project, text: string, modified: number | null): Project {
  const roadmap = parseRoadmap(text);
  const error = roadmap.issues.find((i) => i.severity === "error");
  return { ...project, roadmap, roadmapText: text, roadmapModified: modified, problem: error ? { kind: "roadmap-error", issue: error } : null };
}

/** One line for the sidebar tooltip and the project card. */
export function problemText(p: ProjectProblem): string {
  switch (p.kind) {
    case "missing-folder":
      return "Folder not found. It may have been moved or deleted.";
    case "not-set-up":
      return "This folder has no .horizon/project.json.";
    case "bad-project-json":
      return `Can't read project.json: ${p.message}`;
    case "missing-roadmap":
      return "There's no .horizon/roadmap.md yet.";
    case "roadmap-error":
      return `Can't read roadmap.md, line ${p.issue.line}: ${p.issue.message}`;
    case "read-failed":
      return p.message;
  }
}

// ── New projects ───────────────────────────────────────────────────────────

/** The first colour no other project uses yet (then they repeat). */
/** The first named colour no project uses yet (custom colours don't count). */
export function nextFreeColor(used: ProjectColor[]): PresetColor {
  return PROJECT_COLORS.find((c) => !used.includes(c)) ?? PROJECT_COLORS[used.length % PROJECT_COLORS.length];
}

export function newProjectMeta(fields: { name: string; type: ProjectType; color: ProjectColor }, id: string, now: Date): ProjectMeta {
  return {
    version: 1,
    id,
    name: fields.name.trim(),
    color: fields.color,
    type: fields.type,
    status: "active",
    createdAt: now.toISOString().replace(/\.\d{3}Z$/, "Z"),
    claude: { rule: false, hooks: false },
  };
}

/** A new roadmap.md: a short format note for people and Claude, and one active "v0.1" milestone. */
export function newRoadmapText(today: string, eol = "\n"): string {
  return [
    "# Roadmap",
    "",
    "<!--",
    "Managed by Horizon. Format:",
    "  ## Milestone {#m1 status:active|planned|done start:YYYY-MM-DD due:YYYY-MM-DD}",
    "  - [ ] Task {#t1 priority:high|medium|low due:YYYY-MM-DD tags:a,b}",
    "    Indented plain lines under a task are its description.",
    "    - [ ] Indented checkboxes are subtasks.",
    "Task states: [ ] todo, [/] in progress, [x] done, [-] cancelled.",
    "New milestones and tasks can leave out the {#id}; Horizon adds one.",
    "-->",
    "",
    `## v0.1 {#m1 status:active start:${today}}`,
    "",
  ].join(eol);
}
