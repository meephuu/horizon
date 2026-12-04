# Horizon — Next steps

> Last session: 2026-12-04. Step 2 Part A is done. Pick up from **Step 2 Part B** next time.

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

**Part B**
- [ ] Add a project folder → create `.horizon/` → show it in the sidebar.
- [ ] Build the Dashboard (v4) and Roadmap with real data from your project folders.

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
- `pnpm test`: parser tests. `pnpm typecheck`: TypeScript for the app, tests and Vite config.

## Still open
- Which MVP features matter most (no preference yet; currently all of v0.1 in the spec).
- Should `log.jsonl` be committed to git or ignored?
