// The one-line prompt for "Work on it" (copied to the clipboard) and "Copy prompt" (docs/SPEC.md → 4.2).
// One line avoids quoting problems on Windows. The words come from a template you can change in Settings
// (SPEC 5.7, `config.settings.promptTemplate`); an empty or broken one falls back to the default.

export const PROMPT_PLACEHOLDERS = ["id", "title", "milestone"] as const;

export const DEFAULT_PROMPT_TEMPLATE =
  "Work on task #{id} '{title}' from .horizon/roadmap.md. " +
  "Read the task and its subtasks first, mark it in progress, and update subtasks as you finish them.";

export interface PromptTask {
  id: string;
  title: string;
  /** The milestone's title. Empty when unknown. */
  milestone?: string;
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** Why a template can't be used (the default is used instead), or null when it's fine. */
export function promptTemplateIssue(template: string): string | null {
  if (!template.trim()) return "It's empty.";
  for (const [, name] of template.matchAll(/\{([^{}]*)\}/g)) {
    if (!(PROMPT_PLACEHOLDERS as readonly string[]).includes(name)) {
      return `{${name}} isn't a placeholder. Use {id}, {title} or {milestone}.`;
    }
  }
  if (!template.includes("{id}")) return "It needs {id}, so Claude can find the task.";
  return null;
}

/** The template that's actually used: yours when it's fine, otherwise the default. */
export const usableTemplate = (template: string | undefined): string =>
  template !== undefined && promptTemplateIssue(template) === null ? template : DEFAULT_PROMPT_TEMPLATE;

export function claudePrompt(task: PromptTask, template?: string): string {
  // Straight quotes would end the quoted title in a shell; the curly one reads the same.
  const values: Record<string, string> = {
    id: task.id,
    title: oneLine(task.title).replace(/'/g, "’"),
    milestone: oneLine(task.milestone ?? "").replace(/'/g, "’"),
  };
  return oneLine(usableTemplate(template).replace(/\{(id|title|milestone)\}/g, (_, name: string) => values[name]));
}

/** The prompt for "Draft a roadmap" (SPEC 4.6), with your rough idea when you gave one. One line, like the task prompt. */
export function draftRoadmapPrompt(idea = ""): string {
  const own = oneLine(idea).replace(/"/g, "”");
  return oneLine(
    `Draft this project's roadmap in .horizon/roadmap.md. First read what the project says about itself: README, CLAUDE.md, docs, TODO files, the code's layout and the git log.
    ${own ? `My idea for it: "${own}".` : ""}
    Then show me the milestones with a few example tasks each, and wait for my answer before you write the file.
    When you write it, follow the format described at the top of roadmap.md: finished work goes in done milestones, one active milestone holds what's next, and later work is planned.
    Keep the tasks that are already there, keep titles short, and leave out {#id}s and due dates.`,
  );
}
