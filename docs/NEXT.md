# Horizon — Next steps

> Last session: 2026-12-04. Step 2 Part B2a is done. Pick up from **Step 2 Part B2b** (Board + drag and drop) next time.

## Where we are

| Done | File |
|---|---|
| Product spec: pages, data format, Claude integration, release plan | [docs/SPEC.md](SPEC.md) |
| Product notes: who it's for, problems it solves | [PRODUCT.md](../PRODUCT.md) |
| Design rules: colours, gradients, type, components | [DESIGN.md](../DESIGN.md) |
| **Dashboard design, chosen (v4)**: no stat cards, focus card first, dark Claude button, sun on the today line, name beside the folder | [design/dashboard-v4.html](../design/dashboard-v4.html) |
| **Project page → Overview tab** (draft): shared project header + tabs, milestone, Claude session, Next up, Git | [design/project-overview.html](../design/project-overview.html) |
| **Project page → Roadmap tab** (draft): List + Board views, inline subtasks, tags, Task drawer | [design/project-roadmap.html](../design/project-roadmap.html) |
| **Project page → Activity tab** (draft): timeline with Claude sessions, task changes and commits; side panel with this week's numbers | [design/project-activity.html](../design/project-activity.html) |
| **Project page → Settings tab** (draft): left menu; General, Folder, Claude integration, Git, Danger zone; auto-save | [design/project-settings.html](../design/project-settings.html) |
| Dashboard v1–v3 (earlier, kept for reference) | [v1](../design/dashboard.html) · [v2](../design/dashboard-v2.html) · [v3](../design/dashboard-v3.html) |
| Logo and palette | [idea/](../idea/) |

**Decisions made**
- Claude integration: **Claude Code only** for v0.1. Claude edits `.horizon/roadmap.md` and hooks log its sessions.
  No in-app chat or API key yet; the chat panel is planned for v0.2.
- Dashboard: **v4** (compact, card-based, no stat cards).
- Font: **Geist** for titles and body, **Geist Mono** for data, **Prompt** as the Thai fallback.
- Gradients: **orange → red** (dark, white text) for at most one highlight card and one primary button per screen.
  The **eclipse** palette is only for the progress line and the fill under Claude's chart line.
- Stack: **Tauri 2 + React + TypeScript + Tailwind + shadcn/ui**.
- Projects can be code, uni or creative, so nothing may assume a git repo.
- Board: **3 columns, no Blocked** (2026-12-04).
- A project can have **more than one active milestone** (2026-12-04). The Dashboard focus card and the Overview
  milestone card show the active one **due soonest** (no due date comes last).
- Package manager: **pnpm**. The project uses **git** (2026-12-04).

## Next steps

### Step 1: Design the Roadmap page and Task drawer
The heart of the app: milestones → tasks → subtasks, and what Claude ticked off.
- [x] **Roadmap page**: List view + Board view (Todo / In progress / Done), filters, inline "add task".
- [x] **Task drawer**: status, priority, due date, subtasks, description, task history, **Work on this with Claude**.
- [x] Show live changes clearly: tasks Claude just changed should briefly stand out.
- [x] Mockups: `design/project-overview.html`, `project-roadmap.html`, `project-activity.html`, `project-settings.html` (Dashboard v4 style).
- [x] Ask questions first about how you plan and track tasks before designing.

### Step 2: Start building the real app (split in two sessions)
**Part A** (done 2026-12-04)
- [x] Set up Tauri 2 + React + TypeScript + Vite + Tailwind 4 + shadcn/ui (Radix) in this folder.
- [x] Design tokens from DESIGN.md in `src/index.css` (shadcn names, dark only). Button variants: sunset / outline / ghost / destructive.
- [x] Geist, Geist Mono and Prompt (Thai subset only) bundled through `@fontsource`, so they work offline.
- [x] App shell: custom title bar (no native frame), sidebar, page bar (`src/components/shell/`). Pages are placeholders.
- [x] `roadmap.md` parser, writer and edit helpers in `src/lib/roadmap/` with 39 tests (`pnpm test`).
  Unchanged lines are written back byte for byte; files with errors become read-only and are never overwritten.

**Part B1: Add projects + Dashboard** (done 2026-12-04)
- [x] `.gitattributes` keeps the test fixtures on LF line endings.
- [x] Rust commands (`src-tauri/src/files.rs`, 3 tests): read/write `%APPDATA%/Horizon/config.json`, read a project's
      files, create `.horizon/` (never overwrites a file), write `roadmap.md` safely (temp file, then rename).
- [x] Add project: native folder picker → if `project.json` exists it's just added; otherwise a small dialog
      (name, type, colour) creates `project.json` + `roadmap.md` (a format note + one active "v0.1" milestone).
- [x] Zustand store `src/store/projects.ts`; Dashboard maths in `src/lib/projects/summary.ts` (17 tests).
- [x] Sidebar: real project list (colour folder, open-task count, "Paused"/"Done", warning icon), right-click →
      **Remove from Horizon** (only edits config.json).
- [x] Dashboard v4 with real data: greeting + date, focus card (horizon line, pace, next tasks), Your projects
      (Active/All + search), Due soon (overdue included). Tasks completed + Recent activity show an empty state.
- [x] Errors shown, never a crash: broken roadmap.md ("line N"), broken project.json, missing folder.
- [x] New milestone attribute **`start:YYYY-MM-DD`** (SPEC 3.1) for the horizon line. Fallback: previous milestone's
      `due`, then the project's `createdAt`. `activateMilestone()` sets it when a milestone becomes active.
- [x] Projects reload when the Horizon window gets focus (live watching is still Step 3).

Notes from B1
- Focus card = the most recently changed active project (roadmap.md save time) with an active milestone; projects
  with errors are skipped. "Last active" uses roadmap.md's save time until `log.jsonl` exists.
- "New task" and the "Claude" buttons from the mockup are left out until they do something (B2 / Step 3).
- The project page is a placeholder (name, path, error banner, milestone list) until B2.
- Not tested by hand yet: picking a folder in the native picker and the small "Add project" dialog
  (automation can't drive the Windows folder picker). Remove, the error states and the Dashboard were checked in the app.

**Decisions for B2** (2026-12-04)
- B2 is split in two sessions: **B2a** (saving, project page, List, Task drawer) and **B2b** (Board + drag and drop).
- **Saving:** clicks (checkbox, status, priority, dates…) save right away. Typed text saves when you leave the field,
  press Enter or close the drawer; long text (description) also saves after ~1 s without typing, as a safety net.
  Why: the file is tiny, so speed isn't the issue; this keeps half-typed text out of the file (Claude and git see
  clean versions) and gives one undo step per edit.
- **Delete** asks first ("Delete this task?"), with its subtasks and description.
- **Undo:** Ctrl+Z / Ctrl+Shift+Z (and Ctrl+Y) in B2a. One step per change; each undo is saved like any other change.
  Undo history is per project and only for this run of the app. If the file changed on disk, history is cleared.
- **Filters:** search box, **Hide done** (on by default; cancelled are hidden unless shown), Priority, Tag,
  Due (overdue / this week / has a due date).

**Part B2a: Project page + List + Task drawer** (done 2026-12-04)
Goal: open a project and manage its tasks with clicks and the keyboard; every change is saved to `roadmap.md`
(only the changed lines).
- [x] Saving: one save path for all edits (`src/lib/projects/save.ts`, queued per project in `src/store/editor.ts`).
      `write_roadmap` now takes the text Horizon last read and refuses to write if the file changed; Horizon then
      reloads, clears undo and shows a banner. Missing `{#id}`s are assigned on every save. Read-only roadmaps are never written.
- [x] Undo/redo (Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y) as decided above. Whole file texts, 100 steps, per project, this run only.
      Keys are ignored while typing in a field (the field keeps its own undo). Small Undo / Redo buttons in the toolbar too.
- [x] Project page: header (folder art, name, description, type, path, Open in editor, Start Claude) and tabs.
      Only **Roadmap** is real; the others say "comes later". Open in editor and Start Claude are shown but disabled.
- [x] Roadmap **List** view: grouped by milestone (collapsible; active ones open), checkbox click = done,
      Shift+click = in progress, subtasks unfold inline (tick + add), type at the bottom of a group to add a task,
      search + Hide done (done fold under "N done") + Show cancelled + Priority / Tag / Due filters.
- [x] **Task drawer**: title, status, priority, due date, milestone (moves the task), tags, subtasks (tick, rename,
      add, delete), description (also saves after 1 s idle; one undo step per visit), delete (confirm), Esc to close.
      **Copy prompt** works (SPEC 4.2 prompt); "Work on this with Claude" is shown but disabled until Step 3.
- [x] **+ Milestone** dialog (Active gets `start:` today). The milestone "…" menu has Rename, Status, Due date and
      Delete (only when empty).
- [x] Parse-error banner with every error line and a read-only view (drawer says "Read-only", nothing can change).
- [x] List / Board switch is shown; Board says "coming next" until B2b.

Notes from B2a
- Tests: 84 (`save.test.ts` covers save / conflict / read-only / undo / redo; `view.test.ts` covers filters,
  references to tasks without an ID, `removeMilestone`). `cargo test`: 4.
- Checked in the real app on throwaway projects (a normal one and a broken one), using `HORIZON_CONFIG_DIR` so the
  real `config.json` wasn't touched. Fixed during the check: text typed right after adding a tag (or subtask) was
  lost because the drawer's focus trap stole focus; Rename from the milestone menu lost focus.
- Not decided yet / left out: subtask reorder (B2b drag), drawer History (needs `log.jsonl`, Step 3),
  stack tags in the header, clicking the path to open Explorer (wired together with Open in editor later).
- Mouse-only quirk seen with automation: the Status submenu in the milestone menu closed when the pointer jumped
  onto it; keyboard and normal mouse movement work. Worth a quick check by hand.

**Part B2b: Board + drag and drop** (session after)
- [ ] Roadmap **Board** view: Todo / In progress / Done, drag cards between columns (dnd-kit), cancelled behind a toggle.
- [ ] Drag to reorder tasks in the List, and between milestones.
- [ ] Drag changes go through the same save + undo path as B2a.

### Step 3: Connect Claude Code
- [ ] The CLAUDE.md rule block (toggle per project).
- [ ] The **Work on this with Claude** button opens Windows Terminal with `claude "<task prompt>"`.
- [ ] Claude Code hooks → `horizon.exe hook` → `.horizon/log.jsonl` → Activity.
- [ ] Watch `roadmap.md` and update the UI live when Claude edits it.

### Step 4: Design and build the remaining MVP pages
- [ ] Project Overview
- [ ] Activity (per project)
- [ ] Add Project modal
- [ ] Welcome / first launch
- [ ] Project Settings and global Settings
- [ ] Empty states for every Dashboard card

## How to run
- `pnpm tauri dev`: the desktop app. `pnpm dev`: the UI only, in a browser at http://localhost:1420.
- `pnpm test`: parser and Dashboard tests. `pnpm typecheck`: TypeScript for the app, tests and Vite config.
  `cargo test` in `src-tauri/`: file command tests.
- **Trying things without touching your real project list:** set `HORIZON_CONFIG_DIR` to another folder and Horizon
  reads/writes `config.json` there. To run a second copy next to an open `pnpm tauri dev`, also give it its own port and
  build folder: `CARGO_TARGET_DIR=<folder> HORIZON_CONFIG_DIR=<folder> pnpm tauri dev --config '{"build":{"devUrl":"http://localhost:1430","beforeDevCommand":"pnpm vite --port 1430 --strictPort --bypass-lock"}}'`.
- **Vitest 5 needs Node 22+.** nvm is on Node 20.19 here, so `pnpm test` fails with `Map.groupBy is not a function`
  until you run `nvm use 22.14.0`.

## Still open
- Which MVP features matter most (no preference yet; currently all of v0.1 in the spec).
- Should `log.jsonl` be committed to git or ignored?
