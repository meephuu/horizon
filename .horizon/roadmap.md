# Roadmap

<!--
Managed by Horizon. Format:
  ## Milestone {#m1 status:active|planned|done start:YYYY-MM-DD due:YYYY-MM-DD}
  - [ ] Task {#t1 priority:high|medium|low due:YYYY-MM-DD tags:a,b}
    Indented plain lines under a task are its description.
    - [ ] Indented checkboxes are subtasks.
Task states: [ ] todo, [/] in progress, [x] done, [-] cancelled.
New milestones and tasks can leave out the {#id}; Horizon adds one.
-->

## Design {#m2 status:done start:2026-12-01}

- [x] Product spec, product notes and design rules {#t1 tags:docs}
  docs/SPEC.md, PRODUCT.md, DESIGN.md.
- [x] Dashboard design, v1 to v4 (v4 chosen) {#t2 tags:design}
- [x] Project page mockups: Overview, Roadmap, Activity, Settings {#t3 tags:design}
- [x] Task drawer design {#t4 tags:design}

## App foundation {#m3 status:done start:2026-12-04}

- [x] Tauri 2 + React + Tailwind + shadcn/ui, design tokens and fonts {#t5}
- [x] App shell: title bar, sidebar, page bar {#t6}
- [x] roadmap.md parser and writer that keeps unchanged lines byte for byte {#t7}
- [x] Add projects and the Dashboard with real data {#t8 tags:dashboard}
- [x] Saving, undo / redo, project page, List view and Task drawer {#t9}
- [x] Board view and drag and drop {#t10}

## Claude Code integration {#m4 status:done start:2026-12-05}

- [x] CLAUDE.md rule block, Start Claude and Work on this in VS Code {#t11 tags:claude}
- [x] Hooks write .horizon/log.jsonl {#t12 tags:claude}
- [x] Live updates and who changed it (you or Claude) {#t13 tags:claude}
- [x] Dashboard Recent activity and Tasks completed, drawer History {#t14 tags:dashboard}
- [x] Own date picker; focus card without a due date {#t15}

## MVP pages {#m5 status:done start:2026-12-07}

- [x] Project Overview tab {#t16}
- [x] Project Activity tab {#t17}
- [x] Project Settings tab {#t18 tags:settings}
- [x] Move a project folder while Horizon runs (poll instead of watch) {#t19}
- [x] Global Settings page {#t20 tags:settings}
- [x] Add Project modal with stack detection and TODO.md import {#t21}
- [x] Welcome page, Claude check and Dashboard empty states {#t22 tags:dashboard}
- [x] Keep the sun's glow inside the progress line {#t23 tags:design}
- [x] Custom colour picker for projects {#t47 tags:design}
  A sixth swatch opens Horizon's own picker (square, hue bar, hex); in Add Project and project Settings.

## v0.1 {#m1 status:active start:2026-12-04}

- [x] Release build: installer and app icon {#t24 priority:high tags:release}
  `pnpm tauri build`; check the installed app finds VS Code and fixes the hook paths.
- [ ] Hand check before release {#t25 priority:high tags:release}
  Things only a person can try (see docs/NEXT.md, "Not checked").
  - [ ] Add Project and Relink with the real Windows folder picker
  - [ ] Claude desktop app and Terminal as where Claude opens
  - [ ] Start Claude from the Dashboard's empty Claude tab
  - [ ] A PC without VS Code: the red notes and the Claude check
- [x] "You left off in…" and project card times from log.jsonl {#t26 tags:dashboard}
  They still use roadmap.md's save time.
- [x] Git commits in the Dashboard's Recent activity {#t27 tags:dashboard}
- [x] A planned milestone on Overview says "Not started yet" {#t28}
  Today it shows a bare 0% line with the sun at the start.
- [x] Live dot per project in the sidebar {#t29 tags:claude}
  SPEC 5: pulsing while a Claude session is live in that project.
- [x] Shortcuts: N for a new task, Ctrl+1…9 to open a project {#t30}
  SPEC 8.
- [x] My tasks page {#t31}
- [x] Activity page across all projects {#t32}
- [x] Search: a Ctrl+K popup for projects and tasks {#t48}
- [x] A new Claude tab can land in the wrong VS Code window {#t33 tags:claude}
  The vscode:// link goes to the VS Code window in front.
- [x] Focus card shows the project with the latest real work {tags:dashboard}
  Only opening a Claude session no longer counts.
- [x] Reorder projects in the sidebar {tags:design}
  Drag, right-click menu or Alt+↑/↓.
- [x] Turning hooks off leaves an empty .claude folder {#t34 priority:low tags:claude}

## v0.2 {#m6 status:planned}

- [ ] Settings: choose another editor, custom claude path {#t35 priority:low tags:settings}
- [x] Horizon installs and updates its own Claude skill {#t49 tags:claude}
  A personal skill (~/.claude/skills/horizon/SKILL.md, written by hand 2026-12-16) teaches every Claude session the
  .horizon/ files and the roadmap format. Let Horizon write it from Settings so it matches the app's version.
- [x] Timeline view in the Roadmap {#t36}
  Milestones on a time axis, with a "today" line.
- [x] Notes tab per project {#t37}
  A decision log that Claude reads for context.
- [ ] Claude panel {#t38 tags:claude}
  Chat about the current project ("break this task down", "what's left?").
- [x] Command palette (Ctrl+K) {#t39}
  Grows from v0.1's Ctrl+K search popup (commands as well as projects and tasks).
- [x] Draft a roadmap with Claude {#t40 tags:claude}
  From a README or a rough idea.

## v0.3 {#m7 status:planned}

- [ ] Inbox {#t41}
  Capture quick ideas and let Claude sort them into projects.
- [ ] Weekly Review {#t42 tags:claude}
  A summary across projects, written by Claude.
- [ ] Horizon MCP server {#t43 tags:claude}
  Tools such as add_task and complete_subtask, so Claude doesn't edit Markdown directly.
- [ ] Stale-project nudges {#t44}
- [ ] Light theme {#t45 tags:design}
- [ ] Embedded terminal {#t46}
