---
name: horizon
description: How to work in a project managed with Horizon, the user's local project manager. Use whenever the project has a `.horizon/` folder, when asked about the project's roadmap, milestones or tasks ("what's next?", "mark it done", "add a task"), when a prompt names a task like "#t12" from `.horizon/roadmap.md`, or when asked to fill in or draft a roadmap.
---

# Working in a Horizon project

Horizon is a desktop app (Tauri) that shows the user's hobby projects: a Dashboard, each project's roadmap as a
List and a Board, and an Activity timeline of Claude sessions, task changes and git commits. It reads plain files
in the project's `.horizon/` folder and watches them, so **when you edit `roadmap.md`, Horizon updates at once**
and shows your changes as Claude's.

## The `.horizon/` folder

| File | What it is | You may |
|---|---|---|
| `roadmap.md` | Milestones, tasks, subtasks. The source of truth. | Read and edit (rules below) |
| `notes.md` | Dated notes: decisions, ideas, context. May not exist yet | Read and add (rules below) |
| `project.json` | Name, description, colour, type, status, Claude switches | Read only, unless the user asks |
| `log.jsonl` | Activity log written by Horizon and by Claude Code hooks | **Never edit, never commit** |
| `.gitignore` | Keeps `log.jsonl` out of git | Leave alone |

If the project's `.claude/settings.local.json` has hooks running `horizon.exe hook`, those log your sessions and
file edits. Don't remove them, and don't touch `log.jsonl` yourself: Horizon works out who changed what.

## `roadmap.md` format

```markdown
# Roadmap

## v0.1 {#m1 status:active start:2026-11-14 due:2026-12-20}

- [/] Set up the project {#t1 priority:high tags:setup}
  One or more indented plain lines are the task's description.
  - [x] A subtask (todo or done only)
  - [ ] Another subtask
- [ ] A todo task {#t2}
- [x] A done task {#t3}
- [-] A cancelled task {#t4}

## v0.2 {#m2 status:planned}
```

- **Milestone**: `## Title {#m<n> status:active|planned|done start:YYYY-MM-DD due:YYYY-MM-DD}`. All attributes
  are optional. Usually one milestone is `active`.
- **Task**: `- [ ]` todo, `- [/]` in progress, `- [x]` done, `- [-]` cancelled.
- **Task attributes** in `{…}` at the end of the line: `#t<n>`, `priority:high|medium|low` (medium is the default,
  so leave it out), `due:YYYY-MM-DD`, `tags:a,b` (comma-separated, no spaces).
- **IDs**: leave `{#id}` out on anything you add. Horizon gives it the next free ID when it next saves the file.
  Never renumber or reuse existing IDs.
- **Order** in the file is the display order.
- The comment block at the top of the file explains the format. Keep it.
- Anything else in the file (other headings, paragraphs) is kept as written. If the file can't be parsed,
  Horizon shows it as read-only until it's fixed, so keep the syntax exact.

## While you work

- Starting a task: change its checkbox to `[/]`. Finished: `[x]`. Tick subtasks as you complete them.
- New work you discover: add it as a task or subtask under the right milestone (no `{#id}`).
- Only change the lines you're working on. Don't rewrite, reword or reorder other tasks.
- Abandoned work: `[-]`, don't delete it, unless the user asks.
- **No due dates** unless the user asks: these are hobby projects without deadlines.
- Horizon's "Work on it" button starts you with a prompt like
  `Work on task #t12 'Title' from .horizon/roadmap.md. Read the task and its subtasks first, mark it in progress,
  and update subtasks as you finish them.` Find the task by its ID.

## `notes.md`

Read it before planning or making a design choice: it says what was decided and why. When the user decides something
that later work should know about, add a note. Keep it to a few lines, and don't log ordinary progress here (the
roadmap and git have that).

```markdown
# Notes

## 2026-12-23 · Title of the decision

What was decided, and why.
```

- Newest first: put a new note above the others, below the top of the file. Create the file if it doesn't exist.
- Each note starts with `## YYYY-MM-DD · Title` and runs until the next dated heading. Use `###` for headings inside one.
- Don't change or remove other notes unless the user asks.

## Drafting a roadmap for an existing project

When asked to fill in an empty or thin roadmap:

1. Read what the project already says about itself: `CLAUDE.md`, `README`, docs, `TODO.md` / `ROADMAP.md`, the
   code's layout and `git log`.
2. Propose the milestone list first (titles, status, a few example tasks each) and wait for the user's answer
   before writing the file.
3. Built work goes in `status:done` milestones with `[x]` tasks, grouped sensibly (one task per feature, character,
   page…). One `status:active` milestone holds what's being worked on now; `status:planned` ones come after.
   Unfinished or "for now" items become open tasks.
4. Keep task titles short. Add a one-line description only where it helps. No due dates, no IDs.
5. Write only `.horizon/roadmap.md` unless asked for more.
