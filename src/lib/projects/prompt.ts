// The one-line prompt for "Work on this in VS Code" (copied to the clipboard) and "Copy prompt" (docs/SPEC.md → 4.2).
// One line avoids quoting problems on Windows.

export function claudePrompt(task: { id: string; title: string }): string {
  const title = task.title.replace(/\s+/g, " ").trim().replace(/'/g, "’");
  return (
    `Work on task #${task.id} '${title}' from .horizon/roadmap.md. ` +
    "Read the task and its subtasks first, mark it in progress, and update subtasks as you finish them."
  );
}
