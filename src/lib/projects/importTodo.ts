// Add Project modal → "Import from TODO.md / ROADMAP.md" (docs/SPEC.md, Add Project modal, step 4).
// Turns a plain checklist into a Horizon roadmap. Decided 2026-12-15:
// - `- [ ]` lines become tasks; checkboxes indented under one become its subtasks (deeper ones too, flattened);
//   other indented lines under a task become its description.
// - Headings (`#` to `######`) that have tasks under them become milestones; tasks before any heading, or under a
//   heading that only names the file ("# TODO"), go in "v0.1".
// - `[x]` stays done, `[/]` in progress, `[-]` / `[~]` cancelled.
// - The original file is never changed: this only builds the text of the new `.horizon/roadmap.md`.
import { assignIds, parseRoadmap, serializeRoadmap, type MilestoneStatus, type TaskStatus } from "@/lib/roadmap";
import { splitAttrs } from "@/lib/roadmap/syntax";
import type { ProjectType } from "./model";
import { newRoadmapText } from "./model";

export interface ImportedSubtask {
  title: string;
  done: boolean;
}

export interface ImportedTask {
  title: string;
  status: TaskStatus;
  subtasks: ImportedSubtask[];
  description: string[];
}

export interface ImportedMilestone {
  title: string;
  tasks: ImportedTask[];
}

export interface ImportPlan {
  milestones: ImportedMilestone[];
  tasks: number;
  done: number;
  subtasks: number;
}

const CHECKBOX_RE = /^([ \t]*)(?:[-*+]|\d+[.)])[ \t]+\[(.)\](?:[ \t]+(.*?))?[ \t]*$/;
const HEADING_RE = /^#{1,6}[ \t]+(.*?)[ \t]*$/;
const FENCE_RE = /^[ \t]*(`{3,}|~{3,})/;
/** A heading that only names the file ("# TODO", "# Roadmap"): its tasks go in "v0.1", not a milestone called "TODO". */
const FILE_TITLE_RE = /^(todo|to[- ]?do|to[- ]?do list|todos|roadmap|tasks?|backlog|checklist)$/i;

const STATUS: Record<string, TaskStatus> = { " ": "todo", x: "done", X: "done", "/": "in_progress", "-": "cancelled", "~": "cancelled" };

function width(line: string): number {
  let w = 0;
  for (const ch of line) {
    if (ch === " ") w += 1;
    else if (ch === "\t") w += 4;
    else break;
  }
  return w;
}

/**
 * One line of title text that Horizon will read back the same way: whitespace collapsed, and a trailing `{…}` that
 * would be taken for attributes (e.g. `{#t3}` from another tool) turned into `(…)`.
 */
function cleanText(text: string): string {
  const t = text.replace(/\s+/g, " ").trim();
  return splitAttrs(t).tokens === null ? t : t.replace(/\{([^{}]*)\}\s*$/, "($1)");
}

/** A heading without its closing `#`s. */
const headingTitle = (text: string) => cleanText(text.replace(/[ \t]+#+[ \t]*$/, ""));

/** Reads the checklist in a TODO.md / ROADMAP.md. Never fails; a file without checkboxes gives an empty plan. */
export function readTodo(text: string): ImportPlan {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const milestones: ImportedMilestone[] = [];
  let current: ImportedMilestone | null = null;
  let task: ImportedTask | null = null;
  let taskWidth = 0;
  let fence: string | null = null;
  let comment = false;

  const group = (): ImportedMilestone => {
    if (!current) {
      current = { title: "v0.1", tasks: [] };
      milestones.push(current);
    }
    return current;
  };

  for (const line of lines) {
    if (fence) {
      if (line.trim().startsWith(fence)) fence = null;
      continue;
    }
    if (comment) {
      if (line.includes("-->")) comment = false;
      continue;
    }
    const f = FENCE_RE.exec(line);
    if (f) {
      fence = f[1];
      continue;
    }
    if (line.trimStart().startsWith("<!--")) {
      if (!line.includes("-->")) comment = true;
      continue;
    }

    const h = HEADING_RE.exec(line);
    if (h) {
      const title = headingTitle(h[1]);
      task = null;
      if (FILE_TITLE_RE.test(title)) {
        current = null;
        continue;
      }
      current = { title: title || "Untitled", tasks: [] };
      milestones.push(current);
      continue;
    }

    const c = CHECKBOX_RE.exec(line);
    if (c) {
      const title = cleanText(c[3] ?? "");
      if (!title) continue;
      if (task && width(line) > taskWidth) {
        task.subtasks.push({ title, done: c[2] === "x" || c[2] === "X" });
        continue;
      }
      task = { title, status: STATUS[c[2]] ?? "todo", subtasks: [], description: [] };
      taskWidth = width(line);
      group().tasks.push(task);
      continue;
    }

    // Indented plain text under a task is its description; anything else ends the task.
    if (task && line.trim() !== "" && width(line) > taskWidth) {
      task.description.push(line.trim());
      continue;
    }
    if (line.trim() !== "") task = null;
  }

  const kept = milestones.filter((m) => m.tasks.length > 0);
  // Two groups with the same name (e.g. two "v0.1" runs before and after an empty heading) become one.
  const merged: ImportedMilestone[] = [];
  for (const m of kept) {
    const same = merged.find((x) => x.title.toLowerCase() === m.title.toLowerCase());
    if (same) same.tasks.push(...m.tasks);
    else merged.push(m);
  }
  const tasks = merged.flatMap((m) => m.tasks);
  return {
    milestones: merged,
    tasks: tasks.length,
    done: tasks.filter((t) => t.status === "done").length,
    subtasks: tasks.reduce((n, t) => n + t.subtasks.length, 0),
  };
}

/** A milestone whose tasks are all done or cancelled is done; the first other one is active (from today); the rest are planned. */
function statuses(plan: ImportPlan): MilestoneStatus[] {
  let activeGiven = false;
  return plan.milestones.map((m) => {
    if (m.tasks.every((t) => t.status === "done" || t.status === "cancelled")) return "done";
    if (activeGiven) return "planned";
    activeGiven = true;
    return "active";
  });
}

/** The new roadmap.md for an imported plan: Horizon's format note, then the milestones with IDs. An empty plan gives the usual new roadmap. */
export function importedRoadmapText(plan: ImportPlan, today: string): string {
  if (plan.tasks === 0) return newRoadmapText(today);
  const base = newRoadmapText(today).split("\n");
  // Keep the title and format note; the usual "## v0.1" milestone is replaced by the imported ones.
  const lines = base.slice(0, base.findIndex((l) => l.startsWith("## ")));
  const status = statuses(plan);
  plan.milestones.forEach((m, i) => {
    const start = status[i] === "active" ? ` start:${today}` : "";
    lines.push(`## ${m.title} {status:${status[i]}${start}}`, "");
    for (const t of m.tasks) {
      const box = { todo: " ", in_progress: "/", done: "x", cancelled: "-" }[t.status];
      lines.push(`- [${box}] ${t.title}`);
      // A description line that would open a code block or comment in roadmap.md is left out.
      for (const d of t.description) if (!FENCE_RE.test(d) && !d.includes("<!--")) lines.push(`  ${d}`);
      for (const s of t.subtasks) lines.push(`  - [${s.done ? "x" : " "}] ${s.title}`);
    }
    lines.push("");
  });
  const roadmap = assignIds(parseRoadmap(lines.join("\n")));
  return serializeRoadmap(roadmap);
}

/** "12 tasks (4 done) and 3 subtasks in 2 milestones". */
export function importSummary(plan: ImportPlan): string {
  const n = (k: number, one: string, many = one + "s") => `${k} ${k === 1 ? one : many}`;
  let s = n(plan.tasks, "task");
  if (plan.done) s += ` (${plan.done} done)`;
  if (plan.subtasks) s += ` and ${n(plan.subtasks, "subtask")}`;
  return `${s} in ${n(plan.milestones.length, "milestone")}`;
}

// ── Project type from the detected stack ───────────────────────────────────

const UNI_STACKS = new Set(["LaTeX", "Jupyter"]);
const CREATIVE_STACKS = new Set([
  "Blender",
  "Photoshop",
  "Krita",
  "Clip Studio",
  "Aseprite",
  "Affinity",
  "Procreate",
  "Figma",
  "Ableton",
  "FL Studio",
]);

/**
 * The type the modal starts on: Code when any code stack was found, then Uni for LaTeX / notebooks,
 * then Creative for art and music files. Nothing found → Code, as before.
 */
export function guessType(stack: string[]): ProjectType {
  if (stack.some((s) => !UNI_STACKS.has(s) && !CREATIVE_STACKS.has(s))) return "code";
  if (stack.some((s) => UNI_STACKS.has(s))) return "uni";
  if (stack.some((s) => CREATIVE_STACKS.has(s))) return "creative";
  return "code";
}
