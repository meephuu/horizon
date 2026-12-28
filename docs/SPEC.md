# Horizon — Product Spec

> Status: Draft v0.2 · Last updated: 2026-12-01 · Design system: [DESIGN.md](../DESIGN.md) · Dashboard mockup: [design/dashboard.html](../design/dashboard.html)

Horizon is a local desktop app for managing personal projects together with Claude.
You add a folder and it becomes a project. Horizon keeps the project's roadmap, tasks and activity
**inside that folder** as plain files. Claude Code can then read and update them while it works,
and Horizon shows the changes live.

---

## 1. Goals and non-goals

### Goals
- One place to see every project: what's in progress, what's next, what's due.
- Roadmaps with milestones → tasks → subtasks that **Claude can update by itself** while working.
- See what Claude did in each project (sessions, tasks completed, files changed).
- Start a Claude session on a specific task in one click.
- Minimal and quiet UI. It should feel calm to open every day.

### Non-goals (for now)
- No cloud sync, accounts, or multiple users.
- No mobile app.
- No built-in code editor. Horizon opens your editor; it doesn't replace it.
- No time tracking or billing.

---

## 2. Core concepts

| Concept | Description |
|---|---|
| **Project** | A folder on disk that Horizon tracks. Identified by its `.horizon/project.json`. |
| **Milestone** | A group of tasks with an optional due date (e.g. "v0.1 MVP"). More than one milestone can be *active* at the same time. |
| **Task** | A unit of work inside a milestone. It has a status, priority, optional due date and description. |
| **Subtask** | A checklist item under a task. Only done/not done. |
| **Activity event** | Something that happened: a Claude session started or ended, a task changed, files were edited, a commit was made. |
| **Live session** | A Claude Code session currently running in a project folder (known from hooks). |

---

## 3. Data storage

### 3.1 Per project: `.horizon/` folder

Horizon creates this folder inside every project:

```
<project>/
  .horizon/
    project.json   ← project metadata
    roadmap.md     ← milestones, tasks, subtasks (source of truth)
    notes.md       ← dated notes: decisions, ideas, context (made with the first note, 5.9)
    log.jsonl      ← activity events, one JSON object per line
```

These files are meant to be committed to git, except `log.jsonl`, which stays on this computer (decided 2026-12-06):
when the hooks are turned on (or the first event is logged), Horizon writes `.horizon/.gitignore` containing
`log.jsonl`. An existing `.horizon/.gitignore` is left alone, and the project's own `.gitignore` is never touched.

#### `project.json`
```json
{
  "version": 1,
  "id": "b3f1c9e2-…",
  "name": "Horizon",
  "color": "ember",
  "type": "code",
  "status": "active",
  "deadline": "2027-02-01",
  "createdAt": "2026-12-01T10:00:00Z",
  "claude": { "rule": true, "hooks": true }
}
```
- `color`: one of `gold | ember | crimson | wine | core`, or a custom colour from the colour picker as `#RRGGBB` (added 2026-12-15).
- `type`: one of `code | uni | creative`. Picked when the project is added; changeable in project Settings → General.
- `status`: `active | paused | done | archived`.
- The stack (React, Python, …) is **detected** each time the project loads. It isn't stored.

#### `roadmap.md` format

Plain Markdown that people and Claude can both read and edit. Metadata goes in `{…}` at the end of a line.

```markdown
# Roadmap

## v0.1 — MVP {#m1 status:active start:2026-11-14 due:2026-12-20}

- [/] Set up Tauri project {#t1 priority:high due:2026-12-05}
  Scaffold the app with React + Tailwind and wire the palette tokens.
  - [x] Init Tauri 2 app
  - [ ] Add Tailwind and design tokens
- [ ] Add Project modal {#t2 priority:medium}
- [x] Pick palette {#t3}

## v0.2 — Polish {#m2 due:2027-01-15}

- [ ] Timeline view {#t4}
```

Rules:
| Syntax | Meaning |
|---|---|
| `## Title {#m1 …}` | Milestone. Attributes: `status:active\|planned\|done`, `start:YYYY-MM-DD`, `due:YYYY-MM-DD`. `start` is set by Horizon when a milestone is created or becomes active; if it's missing, the Dashboard's horizon line starts at the previous milestone's `due`, or else at the project's `createdAt` |
| `- [ ]` | Task: todo |
| `- [/]` | Task: in progress |
| `- [x]` | Task: done |
| `- [-]` | Task: cancelled |
| `{#t1 priority:high due:… tags:ui,parser}` | Task attributes. `priority:high\|medium\|low` (default `medium`); `tags:` comma-separated, no spaces |
| Indented plain lines under a task | Task description |
| Indented `- [ ]` / `- [x]` under a task | Subtasks (todo/done only) |

- **IDs**: `#m<n>` for milestones, `#t<n>` for tasks. IDs are optional when writing. If Claude or you add a
  line without one, Horizon assigns the next free ID the next time it saves that file.
- **Order** in the file is the display order.
- **Round-trip safety**: the parser must keep any content it doesn't understand (other headings,
  paragraphs, comments) exactly as written, and only rewrite the lines it changes.
- If the file can't be parsed, Horizon shows the error with the line number and switches the roadmap
  to read-only until the file is fixed. It never overwrites a file it couldn't parse.

#### `log.jsonl` format
```json
{"ts":"2026-12-01T10:02:11.000Z","source":"claude","type":"session_start","sessionId":"abc","how":"startup"}
{"ts":"2026-12-01T10:05:40Z","source":"claude","type":"file_changed","sessionId":"abc","path":"src/App.tsx"}
{"ts":"2026-12-01T10:06:02Z","source":"claude","type":"task_status","taskId":"t1","from":"todo","to":"in_progress"}
{"ts":"2026-12-01T10:30:00Z","source":"claude","type":"session_end","sessionId":"abc","how":"other"}
{"ts":"2026-12-01T11:00:00Z","source":"user","type":"task_added","taskId":"t5","title":"Write spec"}
```
- `source`: `claude | user | horizon`.
- `type`: `session_start | session_end | file_changed | task_added | task_status | task_edited | task_deleted | subtask_done | milestone_changed`.
- Task events carry `taskId` (when the task has one) and `title`; `task_status` adds `from` / `to`, `task_edited` adds
  `fields` (`title | priority | due | tags | milestone | description | subtasks`), `subtask_done` adds `subtask`,
  `task_added` adds `milestone`, `milestone_changed` adds `change` (`added | removed | renamed | status | due`) and
  `from` / `to`. Events made while a Claude session is live carry its `sessionId`.
- `how` (from the hook): on `session_start` it's `startup | resume | clear | compact`; on `session_end` it's the
  reason Claude Code gives (`clear | logout | prompt_input_exit | other` …).
- `file_changed.path` is relative to the project with forward slashes, or the whole path if the file is outside it.
  Only the path is logged, never the file's contents (Claude Code passes the whole old file to the hook).
  Since 2026-12-07 it also carries `added` / `removed`: line counts from the edit's patch (every line for a new file),
  left out when Claude Code doesn't say.
- Git commits are **not** stored here. They're read from `git log` when needed (read-only: `rev-parse`, `log`, with
  optional locks off; folders that aren't repos simply show no git).

### 3.2 Global app data

Stored in `%APPDATA%/Horizon/config.json`:
```json
{
  "projects": [
    { "path": "D:/Work-Uni/hobby/horizon", "pinned": true, "order": 0 }
  ],
  "settings": {
    "claudeApp": "vscode",
    "editorCommand": "code",
    "claudePath": "claude",
    "promptTemplate": "…"
  }
}
```

---

## 4. Claude integration (MVP)

There are three parts, and each one can be turned on or off per project.

### 4.1 CLAUDE.md rule
If it's enabled, Horizon adds a marked block to the project's `CLAUDE.md` (and creates the file if it's missing).
It only ever edits the content between the markers.

```markdown
<!-- horizon:start -->
## Project roadmap (managed with Horizon)
This project's roadmap lives in `.horizon/roadmap.md`. While you work:
- When you start a task, change its checkbox to `[/]`. When it's finished, change it to `[x]`.
- Tick subtasks as you complete them.
- If you discover new work, add it as a new task or subtask under the right milestone
  (leave out the `{#id}`, Horizon assigns one).
- Don't rewrite or reorder tasks you're not working on.
- Follow the format described at the top of `.horizon/roadmap.md`.
- If `.horizon/notes.md` exists, read it for decisions and context. When a decision is made that later work
  should know about, add a note there: `## YYYY-MM-DD · Title`, newest first, then the reason in a few lines.
<!-- horizon:end -->
```

- Turning it off removes the block (and the blank line Horizon put before it). If that leaves `CLAUDE.md` empty,
  the file is deleted, since Horizon made it.
- If the markers are broken (a start without an end, or two blocks), Horizon doesn't touch the file and says why.
- While it's on, Horizon puts the block back (or updates its text) each time it opens Claude for the project.
- The on/off switch is in project **Settings → Claude integration** and, as a shortcut, the **Start Claude** menu.

### 4.2 "Work on this in VS Code"
Claude Code is used in **VS Code** (the extension) or the **Claude desktop app**, not a terminal (decided 2026-12-05).
- **Start Claude** (project header) opens the project folder in VS Code (`Code.exe "<project path>"`), then opens a new
  Claude tab in that window with the link `vscode://anthropic.claude-code/open`. **No prompt is typed into the box.**
- **Work on this in VS Code** (Task drawer) does the same, and also copies the task's one-line prompt to the clipboard
  and says so, so you can paste it with Ctrl+V when you're ready:

  ```
  Work on task #t1 'Set up Tauri project' from .horizon/roadmap.md. Read the task and its subtasks first, mark it in progress, and update subtasks as you finish them.
  ```
- **Copy prompt** puts the same prompt on the clipboard without opening anything. Its words can be changed in
  Settings (5.7).
- **Where Claude opens** is an app-wide choice in the Start Claude menu and in Settings (5.7): **VS Code** (default),
  **Claude desktop** (`claude://code/new`; it can't choose a local folder, so you pick it there) or **Terminal**
  (Windows Terminal running `claude` in the folder). Button labels follow it ("Work on this in Claude", "… in Terminal").
- VS Code asks once whether the Claude extension may open the link; tick "Do not ask me again" to skip it after that.

### 4.3 Hooks → Activity
If it's enabled, Horizon writes Claude Code hooks into the project's `.claude/settings.local.json`
(this file isn't committed by default). **New projects start with it on** (decided 2026-12-07). In projects where it's
off, the Overview's Claude card and the Activity tab offer a **Turn on** button. Each hook runs Horizon's own binary in CLI mode:

```json
{
  "hooks": {
    "SessionStart": [{ "hooks": [{ "type": "command", "command": "\"<horizon.exe>\" hook" }] }],
    "PostToolUse":  [{ "matcher": "Edit|Write|MultiEdit",
                       "hooks": [{ "type": "command", "command": "\"<horizon.exe>\" hook" }] }],
    "SessionEnd":   [{ "hooks": [{ "type": "command", "command": "\"<horizon.exe>\" hook" }] }]
  }
}
```
- `horizon.exe hook` reads the hook JSON from stdin (`hook_event_name`, `session_id`, `cwd`,
  `tool_input.file_path`), appends an event to `.horizon/log.jsonl` of the nearest folder (starting at
  `$CLAUDE_PROJECT_DIR`, else `cwd`, and going up) that has `.horizon/project.json`, and exits. It never creates
  `.horizon/`, so a stray hook in another folder does nothing.
- On Windows, Claude Code runs hook commands through **Git Bash**, so the path is written with forward slashes and
  quoted: `"C:/…/horizon.exe" hook`. Paths in the hook JSON start with a lower-case drive (`c:\…`).
- It must be fast (< 100 ms), must **always exit 0**, and must never print to stdout. A broken Horizon
  must never break Claude.
- When Horizon starts, it checks that the `<horizon.exe>` path in each project's hooks is still
  correct (it can change after an app update) and fixes it.
- Uninstalling runs `horizon.exe uninstall` first (`src-tauri/installer-hooks.nsh`, not during an update), which takes
  Horizon's hooks out of every project in config.json. Everything else stays, and installing again puts the hooks back
  at the first start. Projects taken off the list before that keep theirs.
- Merge carefully: keep any existing hooks the user already has, and only add or remove Horizon's entries
  (any command ending in `horizon.exe" hook`, whatever its folder). If only Horizon's hooks were in the file,
  turning them off deletes it. A file that isn't valid JSON is never overwritten.
- The on/off switch ("Activity hooks") is in project **Settings → Claude integration** and, as "Log Claude's sessions",
  the **Start Claude** menu.
  Horizon also brings the hooks up to date each time it opens Claude for the project.
- Hooks don't see every change: Claude sometimes edits files with Bash (`echo >> file`), which no Edit|Write
  matcher catches. Changes to `roadmap.md` are covered by watching the file (4.4).

### 4.4 Who changed the roadmap?
Horizon watches `roadmap.md`. When it changes:
- If the change came from Horizon's own UI, it was already logged as `source: user`.
- If a Claude session is live in that project, Horizon diffs the old and new task states and logs them as `source: claude`.
- Otherwise it logs them as `source: user` (an edit by hand). Without the hooks there's never a live session, so
  everything Claude changes is credited to you; that's why the hooks are on by default.
- "Live" means: the log has a `session_start` for that session and no `session_end` after it, and the session's last
  event is less than 12 hours old (a crash or a sleeping PC never sends the end). The most recently active such
  session's ID goes on the events.
- Tasks are matched between the old and new file by `{#id}`, then by title for tasks with no ID yet. Moving tasks
  around logs nothing. Versions with parse errors are skipped.
- Every project logs task changes this way, whether or not its Claude hooks are on (decided 2026-12-06).
- Tasks Claude just changed get a short warm tint (about 3 s) in the List and Board.

### 4.5 Horizon's Claude skill (v0.2, 2026-12-23)
A personal skill, `~/.claude/skills/horizon/SKILL.md` (`CLAUDE_CONFIG_DIR` is followed), teaches every Claude session
the `.horizon/` files and the roadmap format, even in projects without the CLAUDE.md rule.
- The text ships with the app (`src/lib/projects/skill/SKILL.md`). Raise `SKILL_VERSION` in `skill.ts` when a
  release changes it.
- Settings → Claude Code → **Horizon skill**: Install, Update, Replace or Remove.
- Horizon's copy ends with a marker line: its version and a hash of the text. The hash tells an untouched copy from one
  you edited. At start Horizon updates only an **untouched, older** copy. It never installs the skill by itself.
- A copy you changed, or one Horizon didn't write, is left alone. **Replace** asks first and moves it to the Recycle Bin.

### 4.6 Draft a roadmap with Claude (v0.2, 2026-12-23)
A dialog that builds a prompt and, like Work on it, copies it and opens Claude; nothing is sent by itself. You can add a
rough idea. The prompt asks Claude to read the project, **show the milestones and wait for your answer** before it writes
`roadmap.md`, to keep the tasks already there, and to leave out IDs and due dates.
Opened from the Start Claude menu, the palette, and a card in the Roadmap while it has no tasks.

---

## 5. Pages

The sidebar is always visible:
```
[logo] Horizon
  Dashboard
  ─────────
  PROJECTS
  ● project-a      ← color dot; pulsing when a Claude session is live
  ● project-b
  + Add project
  ─────────
  Settings
```
Drag a project to move it, or use its right-click menu or `Alt+↑/↓` (2026-12-23). The order is saved in config.json
and used everywhere projects are listed, and by `Ctrl+1…9`.
Selecting a project opens it with tabs: **Overview · Roadmap · Notes · Activity · Settings**.

### 5.1 Welcome / Onboarding
Shown when no projects have been added.
- Centered logo with a soft glow, plus "Welcome to Horizon" and one line about what it does.
- **Claude Code check** (decided 2026-12-15): checks what Horizon opens, since the VS Code extension brings its own
  Claude Code: VS Code, the Claude Code extension (version) and the `claude` command (`claude --version`). Only what
  the chosen app needs counts as missing; links to Settings. A custom path field comes later.
- Primary button: **Add your first project** (gradient) → opens the Add Project modal.

### 5.2 Dashboard
The overview across all projects. **Chosen design: [design/dashboard-v4.html](../design/dashboard-v4.html)** (compact, card-based, no stat cards).
- **Page bar** (sticky): breadcrumb; **New task** and **Add project** buttons.
- **Header**: greeting, a "You left off in *project* N min ago" line, and the date.
- **Focus project card** (4 cols, first): the project with real work most recently (a task change, file edit or commit; only opening a
  Claude session doesn't count, 2026-12-23), with milestone, due date, days left, a Live pill, % done, and the **horizon line**
  (weekly ticks, today notch with the sun on it, "about N tasks behind/ahead of pace"). Then the task Claude is on and the next task,
  then **Open** and **Work on this in VS Code** (both outline buttons).
- **Tasks completed chart** (8 cols): weekly tasks done over the last 13 weeks, with Claude as a solid ember line with the
  horizon-colour fill and You as a dashed line. Hovering shows that week's numbers. The range is fixed at 13 weeks
  (decided 2026-12-07). A task counts once, in the week it was last marked done, unless it was reopened since.
- **Your projects**: folder cards (folder drawing in the project colour with the name, description, type and status beside it, milestone meter and %,
  **Open** / **Claude** buttons). Filter: Active / All, plus search.
- **Recent activity** (8 cols): the latest 8 pill rows (what happened · project · by · when). Filter: All / Claude / You.
  One row per task change; a whole Claude session is one row ("Session · 41 min, 12 files"); edits and single file
  changes aren't rows; empty sessions are hidden. Clicking a task row opens it in the Task drawer.
- **Due soon** (4 cols): tasks and milestones due in the next 7 days, with a date block on each row.
- Empty states for each section (2026-12-15): one line and at most one action (Add a task, Open roadmap, Turn on
  logging, Start Claude); the empty chart stays faint behind its line. No due-date nudges.

### 5.3 Project → Overview
- **Header**: project name, folder path (click to open in Explorer), detected stack tags, status pill.
  Actions: **Start Claude** (opens Claude in VS Code with no prompt; see 4.2), **Open in editor**.
- Projects open on this tab.
- **Milestone card**: active milestone name, due date, days left, and the **horizon progress line** (gradient).
  Done / In progress / Todo counts, the pace, and "at this rate you finish around …" (tasks done per day since the
  milestone started). An **All milestones** menu picks another milestone (with each one's progress). With no due date
  it shows the progress-only line and no hint to add one.
- **Next up**: up to 3 tasks. In-progress tasks come first, then by priority, then by due date. Clicking one opens the Task drawer.
  Each row shows subtasks, priority, due date, and **Claude on it** (a live session is working on it) or **Work on it**
  (opens Claude and copies the task's prompt, as in the drawer).
- **Last Claude session**: when it happened, how long it lasted, tasks completed, number of files changed.
  Shows "Live now" with a pulse if a session is running.
- **Git**: current branch, count of uncommitted changes, commits not pushed (and to pull, as of the last fetch), last 5
  commits. Read-only (`git status`, `git log`); Horizon never fetches. Hidden if the folder isn't a git repo.

### 5.4 Project → Roadmap
- **Toolbar**: view switcher (**List** | **Board** | **Timeline**), search, and filters (status, priority, milestone). Also **+ Task** and **+ Milestone** buttons.
- **List view**:
  - Grouped by milestone. Groups can be collapsed, and the active milestone is marked with a small gradient dot.
  - Each row shows a checkbox (click to mark done, Shift+click to set in progress), title, subtask count `2/5`,
    priority marker and due date.
  - Drag to reorder within or between milestones.
  - Type at the bottom of a group to add a task inline.
  - Clicking a row opens the Task drawer.
- **Board view**: columns **Todo · In progress · Done**. Cancelled tasks are hidden behind a toggle.
  Drag a card between columns to change its status. Filter by milestone (defaults to the active one).
- **Timeline view** (v0.2, 2026-12-23): one bar per milestone on a time axis, with a dashed "today" line. Done is grey,
  active is gold with its share of tasks done filled in, planned is a dashed outline. Clicking one opens it in the List.
  - It works without due dates and never asks for them. Missing dates come from the activity log: a done milestone
    ends at its last finished task (or its due date, or the next one's start); an active one with no due date, or past
    it, runs to today and fades out.
  - Milestones with nothing to place them by are listed under the axis as "No dates".
  - It shows whole milestones, so search and filters are hidden. **+ Task** switches to the List.
- **Live updates**: when `roadmap.md` changes on disk, the view refreshes. Tasks Claude just changed
  briefly flash their status.
- **Parse error**: a banner with the line number, an "Open file" button, and a read-only view.

### 5.5 Project → Activity
- **Live banner** at the top when a Claude session is running ("Claude is working · started 12m ago"),
  with a gradient pulse dot.
- **Timeline** grouped by day, newest first.
  - A **Claude session** is one collapsible item: start and end time, duration, tasks changed, and the list of files changed.
  - Task events: "✓ Completed *Set up Tauri project*" and similar.
  - Git commits are listed in the same timeline.
- **Filters**: source (All / Claude / You / Git; Git only in git repos). Event type and clicking a file to open it are
  left for later (2026-12-07). Shows 14 days; **Load older activity** adds 14 more (only when there is older activity).
- **Unfolded Claude session** shows two lists: tasks/subtasks it changed (with times; click one to open it in the Task
  drawer), and files changed with + / − line counts (sessions logged before 2026-12-07 show "3×" edits instead).
  Task changes made during a session sit inside it; everything else is its own row. Live sessions start unfolded.
- **Side panel** (4 cols, sticky): *This week* (Claude time, sessions, tasks done split Claude / you, files changed,
  Claude time per day) and *Most changed files* this week. A small line shows whether activity hooks are on.
  Mockup: [design/project-activity.html](../design/project-activity.html).

### 5.6 Project → Settings
Mockup: [design/project-settings.html](../design/project-settings.html). A left menu (General · Folder · Claude integration · Git ·
Danger zone) follows the scroll; sections sit in cards on the right. **Every change saves right away** to `project.json`
(a short "Saved" note shows), so there is no Save button.
- **General**: name, description, type (Code / Uni / Creative), color (palette swatches with a live folder preview),
  status (Active / Paused / Done / Archived), deadline (optional, decided 2026-12-07; shown only here for now).
- **Folder**: current path with **Open** (File Explorer) and **Relink** (pick the folder it was moved to; it must have
  `.horizon/project.json`). Horizon's files with their sizes, each opening in VS Code. The detected stack is left for later.
- **Claude integration**: toggles for *CLAUDE.md rule* and *Activity hooks*. Each has a **"Show what it writes"** link that
  unfolds the exact text and the file it goes in. Turning one off removes Horizon's block or entries cleanly.
  The task prompt and where Claude opens (VS Code / Claude desktop / Terminal) are app-wide (link to app Settings).
- **Git**: status only (decided 2026-12-07): repo found + branch, and whether git ignores `.horizon/log.jsonl`.
  No button: Horizon already writes `.horizon/.gitignore` with the log's first line.
- **Danger zone**:
  - *Remove from Horizon* (keeps all files).
  - *Delete Horizon data*: removes the CLAUDE.md block and the hooks, moves `.horizon/` to the **Recycle Bin** (decided
    2026-12-07, so it can be put back) and takes the project off the list. Requires typing the project name to confirm.

### 5.7 Settings (global)
Opened from **Settings** at the bottom of the sidebar or with `Ctrl+,`. Same look as the project Settings tab (left menu
that follows the scroll, cards, changes save on their own). Saved in `config.json` under `settings`; fields Horizon
doesn't know are kept.
- **Claude Code**:
  - **Where Claude opens**: VS Code / Claude desktop app / Terminal (`settings.claudeApp`; the Start Claude menu changes
    the same setting), with a line on what each does.
  - **Task prompt** template with `{id}`, `{title}`, `{milestone}` (buttons type them at the cursor) and a live preview
    (`settings.promptTemplate`; no key = the default from 4.2). Line breaks become spaces, so the prompt stays one line.
    A template that is empty, has an unknown `{…}`, or has no `{id}` is still saved but shown with a red note, and
    the default prompt is copied until it's fixed. **Reset to default** removes the key. (Decided 2026-12-07.)
  - **Horizon skill**: see 4.5.
  - Later: the detected `claude` path and version, and a custom path.
- **Editor**: shows the VS Code that Horizon found (next to `code` on PATH, or its usual install folder). Choosing another
  editor command (default `code`) comes later.
- **Shortcuts**: a read-only list of the shortcuts that work today.
- **About**: version and the logo.

### 5.8 Panels and modals

#### Task drawer (slides in from the right)
- Editable title.
- Status, priority, due date, milestone (dropdowns).
- Subtask checklist: tick, add, reorder, delete.
- Description (plain text, saved to the indented lines in `roadmap.md`).
- History: this task's events from `log.jsonl`.
- **Work on this in VS Code** (gradient button; also copies the prompt), with **Copy prompt** next to it.
- Delete task (with confirmation).
- `Esc` closes the drawer. Changes save automatically.

#### Add Project modal
1. **Pick folder** (native folder dialog).
2. **Detect**: git repo? stack (package.json, pyproject.toml, Cargo.toml, go.mod, …)? existing `.horizon/`?
   existing `TODO.md` / `ROADMAP.md`? The stack shows as tags and picks the starting type; it isn't saved.
   - If `.horizon/` already exists, the project is just added (shows "Existing Horizon project found").
3. **Details**: name (defaults to the folder name) and color.
4. **Roadmap start**: *Empty roadmap* (with one "v0.1" milestone) or *Import from TODO.md / ROADMAP.md*
   (turns existing checkboxes into tasks).
5. **Claude integration**: the two toggles, each with a "what this writes" note. Session logging starts on, the
   CLAUDE.md rule off (CLAUDE.md is often committed; decided 2026-12-15).
6. **Add project** → creates the files and opens the project's Overview.

#### Command palette (`Ctrl+K`, v0.2, 2026-12-23)
v0.1's search popup, which now also runs commands. Groups in order: Projects, Commands, Tasks.
- Nothing typed: the open project's commands (Start Claude, New task, each tab and Roadmap view, Draft a roadmap, Open in
  VS Code, Open folder), then the app-wide ones (go to a page, Add project).
- Typed: every word must match the label, the project's name or a related word ("kanban" finds Board). Up to 6
  commands. Start Claude is offered for the other projects too ("claude cluery").
- A command that can't work is left out, such as New task when `roadmap.md` is read-only.

### 5.9 Project → Notes (v0.2, 2026-12-23)
Decisions, ideas and context in `.horizon/notes.md`, which you and Claude both read and write.
- A form at the top (title optional; `Ctrl+Enter` adds it), then the notes, newest first. Hover one to edit or delete it.
- Format: `## YYYY-MM-DD · Title`, then any text until the next dated heading. Text is shown as typed, not rendered.
- Every save reads the file first and changes only its own note; the rest stays byte for byte. If a note is changed
  outside Horizon while you edit it, what you typed stays in the form and can be added as a new note.
- The file is watched, so Claude's notes show up at once. It's meant to be committed, like the roadmap.

---

## 6. Design system

The style is **compact, card-based and flat**: an almost-black background, flat cards with thin borders, lots of information per screen.
No glass, blur or heavy shadows. Gradients are rare, so when one appears it means "this is the important thing".

> **DESIGN.md is the source of truth** for tokens and component rules. The chosen Dashboard mockup is `design/dashboard-v4.html`
> (`design/dashboard.html` is the earlier v1, kept for reference). The table below is a summary.

### Colors (True Eclipse on near-black; names follow shadcn/ui)
| Token | Hex | Use |
|---|---|---|
| `--background` | `#0A090B` | App background (almost black) |
| `--card` | `#111013` | Raised panels |
| `--muted` | `#19171B` | Hover, selected fills, list-row pills |
| `--border` | `#232025` | 1px borders and dividers |
| `--border-strong` | `#322D34` | Progress tracks |
| `--foreground` | `#FFF6EA` (core) | Main text |
| `--muted-foreground` | `#A0979A` | Secondary text |
| `--subtle` | `#867D81` | Tertiary text and meta |
| `--gold` | `#FFC174` | In-progress status |
| `--ember` | `#E16235` | Live / urgent / high priority, focus ring |
| `--crimson` | `#A12032` | Destructive actions, project dot |
| `--wine` | `#7A1240` | Gradient end, project dot |

### Gradients (two kinds)
| Gradient | Colours | Where |
|---|---|---|
| **Sunset** (orange → red) | Button `#C2511D → #B8421F → #9C2D1D`; card `#B04819 → #A63B1C → #922B1C → #761F1A`. White text. | At most **one highlight card** and **one primary button** per screen |
| **Eclipse** (True Eclipse palette) | wine `#7A1240` → crimson → ember → gold → core | The **horizon progress line**, and the fill under **Claude's chart line** |

Everything else uses flat colours. No gradient text.

### Type and shape
- Font: **Geist** for titles and body (chosen after comparing 5 title and 5 body options); **Geist Mono** for paths, dates, IDs only.
  **Prompt** is the Thai fallback in every font stack (`'Geist', 'Prompt', sans-serif`); bundle its files with the app.
  Numbers use `font-variant-numeric: tabular-nums`.
- Sizes: 11 / 12 / 13 (body) / 22 (page title) / 26 (stat numbers).
- Radius: 6 px (buttons, inputs, row pills), 8 px (icon tiles), 12 px (cards), 14 px (modals and drawer).
- Icons: **Lucide**, 16 px, 1.75 stroke.
- Motion: 150 ms ease-out for hovers and the drawer. The live pulse is a slow 2 s loop. Respects reduced-motion settings.
- Dark theme only in the MVP.

### Logo
Since 1.0.0: the ring **without tails** in the True Eclipse colors, everywhere. `src/assets/horizon-logo.svg` is for the
Welcome page and Settings; `src-tauri/icons/source/app-icon.svg` is the app icon, a little thicker so it holds up small.
The first drafts, with tails, are in `idea/horizon-logo/`. The logo's horizontal line inspired the progress line.

---

## 7. Tech stack and architecture

| Layer | Choice |
|---|---|
| Shell | **Tauri 2** (Rust) |
| UI | **React + TypeScript + Vite** |
| Styling | **Tailwind CSS** with the design tokens above as CSS variables |
| Components | **shadcn/ui** (Radix primitives, copied into the repo). It's restyled with the Horizon tokens, which already use shadcn's variable names. Good fit: unstyled-first, accessible, and easy to keep minimal. |
| State | Zustand |
| Drag and drop | dnd-kit |
| Icons | lucide-react (1.75 stroke) |

**Rust side (commands exposed to the UI)**
- Read/write `project.json`, `roadmap.md` and `log.jsonl`, and the global config.
- Watches each project's `.horizon/` files (a light 500 ms poll, so Windows still lets the folder be moved) → emits
  events to the UI.
- Git info via the `git` CLI (branch, status count, recent commits).
- Open VS Code (and its Claude tab), the Claude desktop app or a terminal; open the editor.
- `horizon.exe hook`: CLI mode for Claude Code hooks (no window).
- Detect the Claude Code path and version.
- Read and merge `CLAUDE.md` and `.claude/settings.local.json`.

**TypeScript side**
- The `roadmap.md` parser and serializer (round-trip safe, covered by unit tests with fixture files).
- All UI.

**Performance targets**: cold start < 1.5 s; a roadmap change on disk shows up in the UI within 300 ms.

---

## 8. Keyboard shortcuts (MVP)
| Key | Action |
|---|---|
| `N` | New task (in the Roadmap) |
| `Esc` | Close the drawer or modal |
| `Ctrl+1…9` | Jump to project 1–9 |
| `Ctrl+,` | Settings |
| `Alt+↑/↓` | Move the focused project in the sidebar |
| `Ctrl+K` | Search, or run a command (5.8) |
| `Ctrl+Enter` | Add or save a note (in Notes) |

Built so far (2026-12-07): `Esc`, `Ctrl+,`, and in the Roadmap `Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y` and `Alt+arrows`
to move the focused task. `N` and `Ctrl+1…9` built 2026-12-16.

---

## 9. Release plan

### v0.1 — MVP
Welcome, Dashboard, Project Overview, Roadmap (List + Board), Activity, Project Settings, Settings,
Task drawer, Add Project modal, CLAUDE.md rule, "Work on this in VS Code", hooks → activity.

### v0.2
- **Timeline view** in the Roadmap (milestones on a time axis, a "today" line).
- **Notes** tab per project (a decision log that Claude reads for context).
- **Claude panel**: chat about the current project ("break this task down", "what's left?").
- **Command palette** (Ctrl+K).
- Draft a roadmap with Claude from a README or a rough idea.

### v0.3
- **Inbox**: capture quick ideas and let Claude sort them into projects.
- **Weekly Review**: a summary across projects, written by Claude.
- **Horizon MCP server**: tools such as `add_task` and `complete_subtask` so Claude doesn't edit Markdown directly.
- Stale-project nudges, light theme, an embedded terminal.

---

## 10. Decisions made
- **2026-12-01 · Claude integration: Claude Code only for v0.1.** Claude Code edits `.horizon/roadmap.md` (guided by the
  CLAUDE.md rule) and hooks log its sessions. No in-app chat or API key in v0.1; the Claude panel stays in v0.2.
- **2026-12-01 · Dashboard design:** v2 (compact, card-based). See [DESIGN.md](../DESIGN.md).
- **2026-12-03 · Dashboard v4:** no stat cards; focus project card first, then the chart; dark "Work on this with Claude";
  project name beside the folder on project cards; the horizon-line sun sits on today.
- **2026-12-03 · Project Activity:** timeline (8 cols) + side panel with this week's numbers (4 cols); git commits are in the
  same timeline; an unfolded Claude session shows tasks ticked and files changed (no prompt or commands list).
- **2026-12-03 · Project Settings:** left menu + section cards; changes save right away; Claude integration shows what it
  writes behind an expandable "Show what it writes" link.
- **2026-12-01 · Font:** Geist for titles and body, Geist Mono for data, **Prompt** as the Thai fallback (Geist has no Thai letters).
- **2026-12-01 · Projects can be any kind** (code, uni, creative). Features must not assume a git repo or a code stack.
- **2026-12-03 · Project page:** the project header (name, path, stack, Live pill, Open in editor, Start Claude) and the tab row stay on all 4 tabs.
  Start Claude is the one orange button there; the Task drawer covers it when open. Overview shows milestone, Claude session, Next up and Git.
- **2026-12-03 · Project type** (code / uni / creative) is stored in `project.json` and set in project Settings.
- **2026-12-04 · Milestones:** a project can have **more than one active milestone**.
- **2026-12-05 · Claude opens in VS Code, not a terminal.** Start Claude and "Work on this in VS Code" open the project in
  VS Code with a new Claude tab and never type a prompt into it; the drawer button copies the task prompt instead.
  Claude desktop and Terminal are other choices.
- **2026-12-03 · Roadmap:** Board keeps 3 columns (no Blocked). List view unfolds subtasks inline. Tasks get **tags** (`tags:` attribute).

## 11. Open questions
1. Should `log.jsonl` be committed to git by default, or ignored?
2. ~~Should the Board have a fourth column, e.g. **Blocked**?~~ No: 3 columns (decided 2026-12-03).
3. ~~Should a project be able to have more than one active milestone?~~ Yes (decided 2026-12-04).
4. Should task due dates show on the Dashboard only for the active milestone, or for all milestones?
