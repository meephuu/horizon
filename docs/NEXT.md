# Horizon — Next steps

> Last session: 2026-12-23 (see the section right below). Before that, 2026-12-15: Step 3 is done. **Step 4 is done**: the project Activity, Overview and Settings tabs, the
> global Settings page, the Add Project modal, Welcome and the Dashboard empty states are built and checked by hand.

## Session 2026-12-28: version 1.0.0
The user finished the hand check (#t25). For the first public release: the no-tails logo in the True Eclipse colors, the
uninstaller takes Horizon's hooks out of the projects (`src-tauri/src/uninstall.rs`), publisher meephuu, MIT license,
README, and the watcher test no longer fails at random. The reference pictures in `idea/design-idea` are no longer in git.
**To release again:** raise the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, run
`pnpm tauri build`, publish the setup .exe as a GitHub release, then change `src/release.ts` in the website
(`../horizon-web`). Not signed, and no updater yet.

## Session 2026-12-23: v0.1 fixes and most of v0.2
**Everything below is on `main`** (v0.2 merged 2026-12-23) and in the Horizon installed on this PC the same day. The
version number is still 0.1.0. Nothing has been pushed to GitHub.

**v0.1 fixes:** the focus card shows the project with the latest real work; projects can be reordered in the
sidebar; the Claude tab opens in the project's own VS Code window; turning logging off removes an empty `.claude`.

**v0.2 features:** the Claude skill in Settings (SPEC 4.5), Draft a roadmap (4.6), the command palette
(5.8), the Notes tab (5.9) and the Timeline view (5.4). v0.2 still has: another editor / custom claude path (#t35) and
the Claude panel (#t38).

Checked in a test copy with scratch projects and a scratch Claude folder: skill install, an edited copy left alone,
Replace, Remove and the update at start; the draft dialog and its copied prompt; palette commands; notes add / edit / delete, a note written from outside
showing up, and typed text kept when that note changes meanwhile; the Timeline with dated, undated and start-only
milestones, and its click through to the List.
**Not checked by hand:** "Copy and open Claude" in the draft dialog, and whether Claude follows the new notes.md lines.

**For you to do:**
1. The hand check before release (#t25).
2. In Settings, press **Replace** on the Horizon skill once: the one on this PC was written by hand, so Horizon
   leaves it alone until you do.

Dev note: editing `SearchDialog.tsx` while the app runs can stop Ctrl+K until you press F5 (hot reload only, not a bug).

## Start here next time (Step 5: before the v0.1 release)
Decided 2026-12-16, in this order:
1. [x] **Small polish** (built and checked by hand 2026-12-16): the sidebar's per-project live dot (SPEC 5),
   `N` in the Roadmap (skipped while typing or while a drawer/menu/dialog is open) and `Ctrl+1…9` (sidebar order,
   archived left out; uses `e.code`, so it works on a Thai layout too; the project link's tooltip shows its key).
   Checked with two scratch projects (`HORIZON_CONFIG_DIR`): a live session in Beta's log showed the dot (an empty
   session shows nothing, like the Claude box); Ctrl+2 / Ctrl+1 opened Beta / Alpha, Ctrl+9 did nothing; N opened and
   focused the add field in List and Board, and did nothing with the Task drawer open. Not seen: the tooltip (a native
   one, outside what the check can capture).
2. [x] **Sidebar pages, simple versions** (decided, built and checked by hand 2026-12-16, all the recommended options):
   - **My tasks**: one card per active project (paused/done left out); in-progress tasks first, then todo, in roadmap
     order. Clicking a task opens the Task drawer on this page.
   - **Activity**: a timeline across projects like a project's Activity tab (sessions, task changes, commits, grouped
     by day), with a project filter and All / Claude / You / Git.
   - **Search**: a `Ctrl+K` popup over the page that finds projects and tasks; Enter opens one. The v0.2 command
     palette grows from it.
   Built: `lib/projects/myTasks.ts` (a task ticked on the page stays, struck through, until you leave it),
   `projectsTimeline` in timeline.ts + `pages/activity/ActivityPage.tsx` (reuses the Activity tab's rows with a project
   tag; git read per shown project like the tab), `lib/projects/search.ts` + `components/SearchDialog.tsx` (every word
   must match; open tasks first; ↑/↓, Enter, Esc; a task opens in its Roadmap with the drawer open). `Ctrl+1…9` now does
   nothing while a drawer or dialog is open.
   Checked with the two scratch projects: My tasks listed both (in progress first, milestone per row), a tick stayed
   struck through, a row opened the drawer; Activity merged both by day with project tags, Claude filter and the
   Project menu worked (tags hidden for one project; no Git tab outside a repo); Ctrl+K "parse" found Beta's two
   tasks, ↓ + Enter opened Parser docs in Beta's Roadmap with the drawer, "alp" + Enter opened Alpha, "zzz" said
   nothing matches. Fixed during the check: the card's "N todo" counted a just-ticked task.
3. [x] **Release build** (built, installed and checked 2026-12-16): `pnpm tauri build` → `src-tauri/target/release/bundle/nsis/Horizon_0.1.0_x64-setup.exe` (2 MB, ~5.5 min).
   Decided 2026-12-16: a setup .exe (NSIS), per user (no admin, `AppData\Local\Programs`); built and installed on this
   PC only, nothing uploaded. **No updater in v0.1**: add it when releases go public (it needs an https host; GitHub
   Releases of the public repo is the likely one). When it comes, it asks first ("Install and restart" / "Later").
   Installs to `%LOCALAPPDATA%\Horizon\horizon.exe` (Tauri's per-user default, not `Programs`); `/S` installs silently.
   Install from your own terminal, not from Claude's shell: the desktop app keeps its own private copy of AppData, so
   an install from there is invisible to you. Checked with the test projects (`HORIZON_CONFIG_DIR`): the installed app
   opened and read them; `horizon.exe hook` from Git Bash wrote a session_end in 0.07 s with no window and the app
   cleared the live dot at once; Turn on (logging) wrote `"C:/Users/phu_a/AppData/Local/Horizon/horizon.exe" hook`.
   Note: the installed app and `pnpm tauri dev` each point hooks at themselves on start (fixHookPaths), so the last
   one opened wins. Unsigned, so Windows SmartScreen may warn on a fresh download (not when built locally).
   Later: `bundle.publisher` (Apps list shows "horizon"); the identifier `com.horizon.app` gets a macOS warning.
   **App icon (temporary, 2026-12-16):** the first build still had Tauri's default icon. Now it's the Glow logo
   (`idea/horizon-logo/horizon-logo-glow.svg`), see-through, cropped to the ring so it fills the icon like other
   taskbar icons (the side lines run off the edges). **The user may draw a new logo later; this one is a stand-in.**
   To change it: edit or replace `src-tauri/icons/source/app-icon.svg` (square, 1024), run
   `pnpm tauri icon src-tauri/icons/source/app-icon.svg`, delete the `android/` and `ios/` folders it makes, then
   `touch src-tauri/build.rs` (changed icons alone don't rebuild the exe, so it keeps the old one) and rebuild.
   Windows caches icons: after a reinstall the desktop shortcut kept Tauri's icon even after `ie4uinit.exe -show` and
   F5. Fixed by stopping Explorer, deleting `%LOCALAPPDATA%\IconCache.db` and
   `%LOCALAPPDATA%\Microsoft\Windows\Explorer\iconcache_*.db`, and starting Explorer again (run it from the user's
   own terminal, not Claude's shell, which sees a private AppData).
Later (v0.2 or after): global Settings' other editor choice and custom claude path.
**Fixed 2026-12-16 (after the v0.1 install):** when a save gave Claude's new milestones their IDs, every task in them
was logged as "moved to another milestone" (41 fake rows in pvz's Activity). `taskChanges` now treats a milestone that
only gained its ID (same title) as the same one, like `milestoneChanges` already did; test added. The 41 lines were
removed from pvz's `log.jsonl` (backup in the session scratchpad). The installed v0.1 still has the bug until rebuilt.
Also seen: Horizon's own saves are always logged as "You" (right for ticks made in the app), and the Horizon repo
has Log Claude's sessions off, so Claude's work here counts as the user's.

**Claude skill (2026-12-16):** a personal skill at `C:\Users\phu_a\.claude\skills\horizon\SKILL.md` (outside the repo)
tells every Claude session what `.horizon/` holds, the roadmap format, how to update tasks and how to draft a roadmap
for an existing project. Keep it in step with SPEC 3 when the format changes. v0.2 task #t49: Horizon installs it.
Small leftovers fixed 2026-12-15: "You left off in…", the project cards' times and the Focus card's pick use the
latest of roadmap save, log event and commit (`lastActiveAt`, `useLastActive`, store/commits.ts reads 10 commits per
project while the Dashboard is open, without stats); Recent activity lists commits (All and a new **Git** tab, author
in "By", click opens the project's Activity tab); a planned milestone with nothing done says "Not started yet" on the
Overview (· starts <date> · N tasks planned) instead of a 0% line. Also 2026-12-15: git and file reads are async
(they froze the window: 4.6 s `git log --shortstat` in pvz), commit stats cached per hash. Not checked by hand: the
Overview's "Not started yet" (the milestone menu needs a real mouse press).

**3b-1: hooks write `log.jsonl`** (done 2026-12-06)
1. ~~Decide first: committed or ignored?~~ **Decided 2026-12-06: ignored.** Horizon writes `.horizon/.gitignore`
   containing `log.jsonl` (never touches the project's own `.gitignore`). History stays on this PC, like
   `.claude/settings.local.json`.
2. Check first that Claude Code hooks in a project's `.claude/settings.local.json` run in the **VS Code extension**
   (the docs only say it clearly for `~/.claude/settings.json`). Try one tiny hook on a throwaway folder before building.
   **Checked 2026-12-06: all three hooks run** from a project's `.claude/settings.local.json` in the VS Code extension
   (SessionStart on opening a Claude tab, PostToolUse after an Edit, SessionEnd on closing the tab or VS Code).
   What we learned:
   - Hook commands run through **Git Bash** (`MSYSTEM=MINGW64`, parent `bash.exe`), so write the `horizon.exe` path with
     forward slashes and quote it.
   - `CLAUDE_PROJECT_DIR` is set, e.g. `c:/Users/...` (lower-case drive letter); `cwd` and `file_path` in stdin also start
     with `c:\`. Compare project paths case-insensitively.
   - stdin always has `session_id`, `transcript_path`, `cwd`, `hook_event_name` (SessionStart adds `source: "startup"`).
     PostToolUse adds `tool_name`, `tool_input.file_path` and `tool_response`, which holds the **whole original file**
     (`originalFile`) and a `structuredPatch`: log only the file path (and maybe line counts), never the contents.
   - Claude sometimes edits files with **Bash** (`echo >> file`), which the Edit|Write|MultiEdit matcher never sees. So
     hooks can't be the only way to know Claude changed `roadmap.md`: 3b-2's file watching + "Claude session is live"
     (SPEC 4.4) must cover it.
   - Reopening VS Code restored an old tab: two SessionStarts and one SessionEnd within 3 s. Pair start/end by
     `session_id`, don't count them.
   - Not tried: the Claude desktop app.
3. [x] `horizon.exe hook`: a no-window CLI mode that reads the hook's JSON from stdin and appends one line to
   `.horizon/log.jsonl`. Fast (< 100 ms), always exit 0, never prints to stdout.
4. [x] Horizon writes the hooks (SessionStart, PostToolUse on Edit|Write|MultiEdit, SessionEnd) into
   `.claude/settings.local.json`, keeping the user's own hooks. On/off in the Start Claude menu, next to the CLAUDE.md
   rule ("Log Claude's sessions"). Fix the `horizon.exe` path on start if it moved (in dev it's `src-tauri/target/debug`).

**3b-2a: live updates and "who changed it"** (done 2026-12-06; details under Step 3 below)
5. [x] Watch `.horizon/` (`notify` crate) so the List / Board update while Claude edits `roadmap.md`; tasks Claude just
   changed briefly stand out.
6. [x] `source: user` / `source: claude` (SPEC 4.4) written to `log.jsonl`. (Reading it is 3b-2b; the Activity tab is Step 4.)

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
| **Project page → Settings tab** (built 2026-12-07): left menu; General, Folder, Claude integration, Git, Danger zone; auto-save | [design/project-settings.html](../design/project-settings.html) |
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
- [x] List / Board switch.

Notes from B2a
- Tests: 84 (`save.test.ts` covers save / conflict / read-only / undo / redo; `view.test.ts` covers filters,
  references to tasks without an ID, `removeMilestone`). `cargo test`: 4.
- Checked in the real app on throwaway projects (a normal one and a broken one), using `HORIZON_CONFIG_DIR` so the
  real `config.json` wasn't touched. Fixed during the check: text typed right after adding a tag (or subtask) was
  lost because the drawer's focus trap stole focus; Rename from the milestone menu lost focus.
- Not decided yet / left out: drawer History (needs `log.jsonl`, Step 3),
  stack tags in the header, clicking the path to open Explorer (wired together with Open in editor later).
- Mouse-only quirk seen with automation: the Status submenu in the milestone menu closed when the pointer jumped
  onto it; keyboard and normal mouse movement work. Worth a quick check by hand.

**Decisions for B2b** (2026-12-05)
- The Board shows **one milestone** at a time (Milestone picker in the toolbar; starts on the active one due soonest).
- **One order everywhere:** Board columns and the List both show tasks in `roadmap.md` order, and dragging up/down on
  either one reorders the file.
- The **Done** column follows **Hide done**: folded under "N done" when it's on (you can still drop on it), all cards when off.
- **Subtasks** can be reordered by drag too (List inline subtasks and the Task drawer).

**Part B2b: Board + drag and drop** (done 2026-12-05)
- [x] Edit helpers: `placeTask` (before / after a task, or end of a milestone; same spot = no change) and `moveSubtask`
      (description lines stay put), `boardView` + `withTaskIds` in `view.ts`. Tests: 93.
- [x] Roadmap **Board** view (`BoardView.tsx`): Todo / In progress / Done, cards with status dot, tags, priority, due
      (overdue in ember), subtask count. Cancelled sit in Done with Show cancelled. "Add task…" at the bottom of Todo and
      In progress (adds with that status); the toolbar's "+ Task" opens the Todo one. Same filters as the List.
- [x] Drag and drop with dnd-kit (`dnd.tsx`): an ember line shows where the task lands; dropping on a column gives the
      card that status; a folded / collapsed / empty place lands at its end. **List:** reorder within a milestone or
      drop into another one (also a folded one).
- [x] Keyboard: **Alt+↑ / Alt+↓** move a row or card past its neighbour; on the Board **Alt+← / Alt+→** move a card
      to the next column. Subtasks: grip handle (Space to pick up, arrows, Space to drop).
- [x] Every drop is one save and one undo step (same path as B2a).

Notes from B2b
- Checked in the real app on a throwaway project (`HORIZON_CONFIG_DIR`): List reorder, drop into a folded milestone,
  Board drop on another column and on the folded Done column, Ctrl+Z, drawer subtask drag, Alt+→ / Alt+↑ (focus
  follows the card), Milestone picker, "+ Task" on the Board. `roadmap.md` changed only the moved lines each time.
- Fixed after the check: closing the Task drawer now gives focus back to the row or card it was opened from (it went
  to the top of the page, since the drawer has no Dialog.Trigger for Radix to return to).
- Holding a dragged task over a folded milestone for ~0.6 s unfolds it, so you can drop between its tasks.

### Step 3: Connect Claude Code (not started; split in two sessions)
Goal: Claude's work shows up in Horizon on its own. Details: [SPEC.md → 4. Claude integration](SPEC.md).
Each part can be turned on or off per project.

**Part 3a: CLAUDE.md rule + "Work on this in VS Code"** (done 2026-12-05)
Decided 2026-12-05: the user works in VS Code or the Claude desktop app, not a terminal, so Claude opens in **VS Code**
and Horizon **never types a prompt in**. SPEC 4.1 / 4.2, PRODUCT.md and DESIGN.md are updated to match.
- [x] **CLAUDE.md rule block**: `withRules()` in `src/lib/projects/claudeRules.ts` (11 tests) puts in, updates or takes
      out only the lines between `<!-- horizon:start -->` and `<!-- horizon:end -->` (plus the blank line before them),
      keeps CRLF files CRLF, creates `CLAUDE.md` if missing and deletes it again if only the block was in it. Broken
      markers (no end, two blocks) → nothing is written and a banner says why. While on, the block is brought up to date
      each time Claude is opened.
- [x] **On/off per project**: the chevron next to **Start Claude** opens a menu: "Open Claude in (all projects)"
      VS Code / Claude desktop app / Terminal (`settings.claudeApp` in config.json), and "Keep Claude rules in CLAUDE.md"
      (`claude.rule` in project.json; only that key changes, other fields are kept).
- [x] **Start Claude** opens the folder in VS Code (`Code.exe <folder>`, found next to `code.cmd` on PATH or in the usual
      install folders), then ~0.6 s later `vscode://anthropic.claude-code/open` (a new Claude tab). Tested by hand before
      building: cold start and with VS Code already open, the tab lands in the project's window. VS Code asks once
      whether the extension may open the link ("Do not ask me again" skips it after that).
      Claude desktop: `claude://code/new` (you pick the folder there). Terminal: Windows Terminal → PowerShell → `claude`.
- [x] **Work on this in VS Code** (drawer; label follows the chosen app) does the same and copies the task prompt,
      with a note "Prompt copied. Paste it into Claude with Ctrl+V". Errors show in the drawer and as the page banner.
- [x] **Open in editor** now opens the folder in VS Code (without Claude).
- [x] Rust: `src-tauri/src/claude.rs` (`read_claude_md`, `write_claude_md` with a changed-on-disk check,
      `open_in_vscode`, `open_claude`) and `write_project_json` in files.rs. `cargo test`: 7. Vitest: 104.
- [x] **Checked in the real app** (throwaway project, `HORIZON_CONFIG_DIR`): menu; rules on → block added to a CRLF
      CLAUDE.md with CRLF kept, `"custom"` field in project.json kept; rules off → CLAUDE.md byte for byte as before;
      CLAUDE.md deleted while on → Start Claude put it back and opened the folder in VS Code with a Claude tab; drawer
      button → prompt on the clipboard, the note shows, VS Code opens a new Claude tab in the project's window.
      Not tried: the Claude desktop and Terminal choices (opening `claude://code/new` would take over the Claude app
      the session ran in), and the "VS Code not found" message.
- Notes: Claude Code asks "Trust this folder?" the first time it opens a folder; clicking the button again on an
  open project adds another Claude tab in that window.

**Part 3b: hooks, log.jsonl and live updates** (the harder part)
- [x] **Claude Code hooks** (SPEC 4.3) in the project's `.claude/settings.local.json` (keep the user's own hooks):
      SessionStart, PostToolUse (Edit|Write|MultiEdit) and SessionEnd run `horizon.exe hook`, which appends one line to
      `.horizon/log.jsonl`. Must be fast (< 100 ms), always exit 0, never print to stdout: a broken Horizon must never
      break Claude. On start, Horizon fixes the `horizon.exe` path in each project's hooks if it moved. (3b-1, below)
- [x] `log.jsonl` feeds the Dashboard's "Recent activity" and "Tasks completed", and the drawer's History. (3b-2b;
      the Activity tab is Step 4)
- [x] **Watch `roadmap.md`** and update the List / Board live when Claude edits it. Tasks Claude just changed briefly stand out. (3b-2a)
- [x] **Who changed it?** (SPEC 4.4): changes from Horizon's UI are `source: user`; file changes while a Claude session
      is live in that project are `source: claude`; anything else is an edit by hand (`source: user`). (3b-2a)

Decided 2026-12-06: `.horizon/log.jsonl` is **ignored** by git (via `.horizon/.gitignore`).

**Part 3b-1: hooks write `log.jsonl`** (done 2026-12-06)
- [x] `src-tauri/src/hook.rs`: `horizon.exe hook` (checked first thing in `main.rs`, before Tauri starts). Finds the
      project by going up from `$CLAUDE_PROJECT_DIR` (else `cwd`) to a folder with `.horizon/project.json`; never creates
      `.horizon/`. Writes `session_start` / `file_changed` / `session_end` with `sessionId`, `how` and a relative `path`;
      never the file contents. UTC time without a date crate. Creates `.horizon/.gitignore` (`log.jsonl`) with the first
      line if missing. Bad input, unknown events and other folders → nothing, exit 0. ~60 ms per call (debug build).
- [x] `src/lib/projects/claudeHooks.ts` (`withHooks`, 12 tests): adds Horizon's three hooks or takes them out; keeps the
      user's hooks and settings; replaces hooks that point at an old horizon.exe or appear twice; leaves the file byte for
      byte when already current; deletes it when only Horizon's hooks were in it; keeps CRLF; refuses broken JSON.
- [x] Rust commands: `read_claude_settings`, `write_claude_settings` (changed-in-between check, creates `.claude/`),
      `horizon_exe`, `ignore_claude_log`. `cargo test`: 15. Vitest: 116.
- [x] **Log Claude's sessions** switch in the Start Claude menu (`claude.hooks` in project.json). Start Claude also brings
      the hooks up to date; once per app start, `fixHookPaths()` points every project's hooks at this horizon.exe.
- [x] **Checked in the real app** (throwaway project with a user `Stop` hook, `HORIZON_CONFIG_DIR`): switch on → hooks
      added, user hook and permissions kept, `.horizon/.gitignore` made; Start Claude → VS Code → Claude edited notes.md →
      log.jsonl got session_start, `file_changed` `notes.md`, session_end; switch off → only Horizon's hooks removed, log kept.
- Notes / quirks seen:
  - VS Code starts **two Claude sessions at once** when it opens the Claude tab (two `session_start`s with different
    IDs; only one does the work, both end). 3b-2 should treat a session with no activity as noise.
  - The **"new Claude tab" link goes to the VS Code window in front**. With another VS Code window open, the tab can
    land in the wrong project (seen during the check). **Fixed 2026-12-23**: Horizon waits for the project's window.
  - Writing settings.local.json re-lays it out as 2-space JSON (one item per line); contents are unchanged.
  - Two Horizon copies (dev + a test copy with its own build folder) will keep pointing the hooks at themselves on start.
  - Not tried: the Claude desktop app, and the path fix after horizon.exe really moved (covered by tests only).

**Decisions for 3b-2** (2026-12-06)
- Split: **3b-2a** live updates + logging (this session), **3b-2b** Dashboard cards + drawer History (next).
- **Your changes are logged in every project** (from Horizon or by hand), not only when the Claude hooks are on.

**Part 3b-2a: live updates and who changed it** (done 2026-12-06)
- [x] `src-tauri/src/watch.rs`: `watch_projects` watches each project's `.horizon/` (`notify` 8, not recursive; since
      2026-12-07 a 500 ms poll instead, see "Moving a project folder" under Step 4) and
      sends `project-files-changed` with the project path once a burst of events has been quiet for 120 ms; only
      roadmap.md and project.json count. `append_log` / `read_log` (the last N bytes, whole lines). `cargo test`: 17.
- [x] `src/lib/projects/changes.ts` (11 tests): `roadmapChanges(before, after)` → task_added / task_deleted /
      task_status / task_edited (fields) / subtask_done / milestone_changed. Tasks pair by `{#id}`, then by title for
      tasks without one, so Horizon assigning an ID isn't a delete + add. Order-only changes log nothing; nothing is logged
      while either version has parse errors. `liveSession(log)`: the most recently active Claude session that started and
      hasn't ended (ignored after 12 h without an end).
- [x] `src/store/live.ts`: on a disk change (after waiting for Horizon's own queued saves), reload the project, log the
      changes as `claude` (with `sessionId`) if a session is live, else `user`; Claude's changes flash for 3 s
      (`.claude-flash` in index.css, from the roadmap mockup) on List rows and Board cards. The watch list follows the
      project list. The window-focus reload stays as a fallback.
- [x] Horizon's own saves (edits, undo, redo, drag) are logged as `source: user` from `useEditor`. Vitest: 127.
- [x] **Checked in the real app** (throwaway project, `HORIZON_CONFIG_DIR`): an edit by hand showed up without a click
      and was logged `user`, no flash; with a (faked) live session, a done task, a ticked subtask and a new task without
      an ID showed up at once, flashed, and were logged `claude` with the session ID; a click in Horizon while that
      session was live logged one `user` line, and giving the new task its ID logged nothing extra.
- Known gaps:
  - Changes made while Horizon isn't running aren't logged (no diff to make). Neither are changes picked up by the
    save-conflict reload, or by the focus reload if it wins the race with the watcher (rare).
  - A change across a broken file (errors → fixed) isn't logged: the diff skips versions with errors.
  - With reduced motion turned on in Windows, there's no flash.
  - Not tried with a real Claude session yet (the hooks part was checked in 3b-1; the session was faked here).

**Decisions for 3b-2b** (2026-12-07)
- Tasks completed: **fixed 13 weeks** (weeks start Monday). Horizon reads the **whole** log.jsonl (capped at 8 MB) instead
  of keeping a summary file.
- Recent activity rows **like the mockup**: one row per task change (Completed / Started / Ticked / Added / Deleted /
  Reopened / Cancelled / milestone changes); a whole Claude session is one row ("Session · 41 min, 12 files", or
  "Working" with the live dot while it runs). Edits (description, tags…) and single file changes aren't rows. Sessions
  with nothing in them (VS Code opens two) are hidden.
- **8 rows** with the All / Claude / You switch. A full list comes with the Activity tab (Step 4).
- Drawer History: **short list, newest first**, the last 5 with "Show all N". Matched by `{#id}`, or by title for events
  logged before the task had one.

**Part 3b-2b: reading the log** (done 2026-12-07)
- [x] `src/lib/projects/activity.ts` (10 tests): `parseLog`, `activityItems` / `recentActivity`, `completedPerWeek`
      (a task counts once, in the week it was **last** marked done, and not if it was reopened since: ticking by mistake,
      unticking or Ctrl+Z counts nothing), `taskHistory` (the same edit saved again and again in a row shows once).
- [x] `src/store/activity.ts`: each project's log, read whole when the project is listed and again whenever it changes.
      `watch.rs` now also sends `project-log-changed` when `.horizon/log.jsonl` changes (hooks or Horizon wrote to it).
      `cargo test`: 17. Vitest: 137.
- [x] Dashboard **Tasks completed** (`CompletedCard.tsx`): Claude solid ember line with the eclipse fill, You dashed grey,
      crosshair + tooltip (rests on this week), a screen-reader table. **Recent activity** (`ActivityCard.tsx`): clicking
      a task row opens the project with that task in the drawer; a ticked subtask shows its task after it.
- [x] Task drawer **History** (`TaskHistory.tsx`) under the description.
- [x] **Checked in the real app** (2 throwaway projects with 13 weeks of made-up logs, `HORIZON_CONFIG_DIR`): chart and
      rows match the logs; a row opened the right task; changing its status in the drawer added History lines at once,
      and moved its completion to this week on the chart; a Claude session appended from outside showed up as "Working"
      with the live dot without a click.
- Notes:
  - The "You" grey line fails the dataviz palette check's colour floor on purpose (DESIGN.md: you are neutral, Claude is
    ember); it's told apart by the dash and the legend.
  - In `pnpm tauri dev`, a hot reload of `activity.ts` / the store can empty the cards until a full reload (F5). Dev only.

**Polish after 3b-2b** (2026-12-07, asked by the user)
- [x] **Own date picker** (`src/components/ui/date-picker.tsx`) instead of the native one, in the Task drawer (Due), the
      milestone "…" → Due date, and + Milestone. Month grid starting on Monday, picked day in warm off-white, today with
      a small ember dot, Today / Tomorrow / Next week / Clear. Keys: arrows, Page Up / Down (Shift: a year), Home / End,
      Enter, Esc. Dates show as "Dec 17" ("Dec 17, 2027" in another year). Typing a date by hand is gone.
- [x] **Focus card without a due date** (fine for projects done for fun): the eclipse line with the sun, at the share of
      tasks done, and no "add a due date" hint.

### Step 4: Design and build the remaining MVP pages
**Decisions** (2026-12-07): git is read **read-only** (`git log` now, `git status` with Overview); the hook logs **line
counts** (`added` / `removed`, never the lines); projects will **open on Overview**; this session builds Activity,
Overview comes next.

- [x] **Project Overview** (2026-12-07; built without a hand check: the user was busy), `src/pages/project/OverviewTab.tsx`:
  - Projects now open on Overview (`freshView()` in src/store/roadmapView.ts).
  - `src/lib/projects/overview.ts` (7 tests): `overviewMilestone()` (picked one, else focus, else first not done),
    `statusCounts()`, `finishForecast()` (done per day since the milestone's start → finish date; only with a due
    date), `nextUp()`, `sessionCard()` (live session, else the one that ended last; tasks it completed),
    `claudeOnIt()` (tasks a live session started / ticked / edited and didn't finish).
  - `nextTasks()` / `compareNext()` in summary.ts: in progress, then priority, then due date (none last), then file
    order. The Dashboard focus card uses the same order now.
  - `git_status(path)` in git.rs (2 more tests): `status --porcelain=v2 --branch` → branch, upstream, ahead / behind,
    changed files. Read-only, no fetch, so "behind" is only as fresh as your last fetch.
  - The horizon line moved to `src/components/horizon-line.tsx` (shared with FocusCard); at 100% it says "Every task
    is done" instead of the pace.
  - Cards: milestone (title · status, due + days left only when there's a due date, "All milestones" picker kept per
    project for this run, Done / In progress / Todo, horizon line + "at this rate you finish around …", or the
    progress-only line with no hint); Claude session ("Live now" or "Last Claude session", focus task opens the
    drawer, Time / Tasks done / Files, "See it in Activity"; tells you to turn on logging when hooks are off); Next up
    (3 rows, row opens the drawer, "Claude on it" or "Work on it" which opens Claude and copies the prompt, "N more to
    do"); Git (branch pill, uncommitted changes in gold, not pushed / to pull, last 5 commits; refresh 30 s + focus;
    hidden when not a repo, then Next up spans the row).
  - **Session logging on by default** (2026-12-07, after Claude's change in project-a showed as "You": its hooks were
    off, so no live session): AddProjectDialog turns on the hooks for new projects (`setClaudeHooks`); projects
    without them get a **Turn on** button (`TurnOnLogging.tsx`) in the Overview's Claude card and Activity's side
    panel. Not chosen: guessing from Claude Code's own `~/.claude/projects/<folder>/*.jsonl` write times.
  - Left out: SPEC's separate "Milestones" list (the picker shows every milestone with its %); "Tasks ticked" in the
    mockup became "Tasks done" (tasks completed in the session).
- [x] **Activity (per project)** (2026-12-07), `src/pages/project/ActivityTab.tsx`:
  - `src/lib/projects/timeline.ts` (6 tests): `timeline()` groups log events and commits by local day; a Claude session
    is one row holding its task changes and files (+/− lines, or "3×" for older logs); repeated edits fold into one;
    `weekStats()` for the side panel; `liveSessionRow()` for the banner.
  - `src-tauri/src/git.rs` (3 tests): `git_log(path, since, max)` → branch + commits with files / insertions / deletions.
    Runs `git -C … rev-parse` / `log` with `GIT_OPTIONAL_LOCKS=0` and no console window. Not a repo → no Git filter.
  - `hook.rs`: `file_changed` gets `added` / `removed` from `tool_response.structuredPatch` (or a new file's line count).
  - UI: live banner; Timeline with All / Claude / You / Git, Expand all, 14 days + "Load older activity" (only when
    there is older log or git history); click a task line to open it in the drawer; commits refresh every 30 s and on
    focus. Side panel: This week (Claude time, sessions, tasks done Claude / you, files, Claude minutes per day), Most
    changed files, and whether sessions are logged.
  - Checked in the dev app on the real horizon repo: commits grouped Today / Yesterday / Sat, Dec 5…, branch and file
    counts right, empty week panel. **Not checked yet:** Claude session rows, the live banner and the side panel with
    data (the test copy with made-up sessions was built, but computer-use access to it timed out). The seed script is
    in the session scratchpad; a quick way is the `HORIZON_CONFIG_DIR` copy from "How to run".
  - Left out for now: the "All events" type filter, clicking a file to open it, branch per commit (the current branch
    is shown for all).
- [x] **Hand check of Overview + Activity** (2026-12-07, test copy with `HORIZON_CONFIG_DIR`; seed script
  `seed.py` in that session's scratchpad: "Alpha app" = git repo with 6 commits + uncommitted files, hooks off, a live
  session; "Thesis" = no git, hooks on, milestone without a due date):
  - Overview: milestone numbers, days left and pace/forecast right; picker switches to v0.2 and back; Next up order
    (in progress, then priority) and "Claude on it"; a row opens the drawer; Git card matches `git status` (branch,
    uncommitted count, no upstream, last 5 commits); Thesis hides the Git card and shows the progress-only line.
  - Activity: live banner, live session row with tasks and files (+/−), Claude / You / Git filters, Expand all, a task
    line opens the drawer with its History, Load older activity, Turn on (hooks off) vs "sessions are logged" (hooks
    on), no Git filter outside a repo. A `session_end` appended from outside ended the session on both tabs without
    a click (Overview → "Last Claude session").
  - **Fixed:** the page bar said "Roadmap" on a freshly opened project (App.tsx's fallback was still `roadmap`); Most
    changed files sorted ties A→Z, so the biggest change could drop out of the top 5: ties now go by lines changed
    (1 test). Vitest: 151.
  - Not clicked: "Work on it" (opens VS Code + copies the prompt; same path as the drawer button checked in 3a).
- [x] **Project Settings** (2026-12-07), `src/pages/project/SettingsTab.tsx`, like design/project-settings.html:
  - Decided first: Git shows **status only** (Horizon already keeps log.jsonl out of git); the project **deadline**
    stays, optional; **Delete Horizon data → Recycle Bin**; the Claude switches stay in the Start Claude menu **too**.
  - Left menu (follows the scroll; a clicked item stays marked until you scroll yourself), "Changes save on their own"
    and a short "Saved to project.json" note.
  - **General**: name and description (save on leaving the field or Enter, Esc puts the old text back; an empty name
    isn't saved), type, colour with a folder preview, status, deadline (own date picker + Clear). One save path:
    `editProjectJson()` in model.ts (2 tests) keeps every other field in place and CRLF, `updateProjectMeta()` in
    store/projects.ts. The Claude switches use it too now.
  - **Folder**: path, **Open** (File Explorer), **Relink** (`relink` in the projects store + `relinkProject()` in
    store/projectSettings.ts: the folder must have `.horizon/project.json`, keeps the list place and the page's
    view). Horizon files with sizes, **Open** in VS Code. A missing folder shows a red note; the Roadmap tab's problem
    card has **Relink in Settings**. The detected stack is left for later.
  - **Claude integration**: the two switches with "Show what it writes" (the rule block; the hooks JSON with this
    horizon.exe) + Copy; where Claude opens (links to the global Settings page since 2026-12-07).
  - **Git**: repo + branch, and whether git ignores `.horizon/log.jsonl` (`git_ignores` → `git check-ignore`).
  - **Danger zone**: Remove from Horizon; Delete Horizon data (type the name; takes out the CLAUDE.md block and the
    hooks, `trash_horizon_data` moves `.horizon/` to the Recycle Bin with the `trash` crate, then removes it).
  - Rust: `horizon_files`, `show_folder`, `trash_horizon_data` (files.rs), `open_horizon_file` (claude.rs),
    `git_ignores` (git.rs). `cargo test`: 24. Vitest: 153.
  - **Checked in the real app** (test copy): description, type, colour, status, deadline + Clear, rename (Esc and
    Enter) all saved to project.json with other fields kept and showed at once in the header and sidebar; both
    switches wrote CLAUDE.md / settings.local.json / .gitignore; menu jump; Delete on a throwaway project (wrong-case
    name kept the button off; then CLAUDE.md went back to the user's own text, the hooks file went, `.horizon/` went to
    the Recycle Bin, other files stayed, project left the list); a missing folder (read-only General, red note, Relink
    in Settings, picker Cancel changes nothing). Fixed during the check: the menu jumped to Git after clicking Claude
    integration on a short page.
  - **Not checked:** picking a folder in Relink (automation can't type in the Windows picker); Open folder / Open file
    (would open Explorer / VS Code). Turning hooks off left an empty `.claude/` folder (**fixed 2026-12-23**).
- [x] **Moving a project folder while Horizon runs** (fixed 2026-12-07). Found while checking Settings: Windows refused
  to rename a listed project's folder ("Permission denied" / "in use"), because the `notify` watcher
  (ReadDirectoryChangesW) held `.horizon/` open, and Windows won't rename a folder while anything inside it is open.
  Share flags can't help with that, and notify's own poll watcher compares change times to the whole second (misses a
  second save within the same second). So `watch.rs` now **polls** instead: every 500 ms it checks the size and change
  time of `roadmap.md`, `project.json` and `log.jsonl` in each project's `.horizon/` (3 stats per project, nothing held
  open) and sends the same events after the same 120 ms quiet burst. `notify` is gone from Cargo.toml. Bonus: a
  `.horizon/` that appears later is picked up, and a folder moved away is reported at once (the project shows as
  missing, ready for Relink). Live updates can now lag by up to half a second. `cargo test`: 24 (1 new: changes are
  reported and the watched folder can be renamed).
  Checked with `pnpm tauri dev` + `HORIZON_CONFIG_DIR` (two scratch projects): `mv Alpha Alpha-moved` worked while the app
  ran; a hand edit to Beta's roadmap.md was reloaded and logged to its log.jsonl in under a second with no click; idle
  CPU ~0 ms over 10 s. Not checked: Relink on the moved folder (the Windows folder picker can't be automated).
- [x] **Add Project modal** (2026-12-15), `src/components/AddProjectDialog.tsx`:
  - Decided first (all the recommended options): **one page**, no steps, no mockup; **import** TODO.md / ROADMAP.md;
    **stack tags** shown in the modal and used to guess the type (nothing extra saved); Claude switches start with
    **logging on, CLAUDE.md rules off** (CLAUDE.md is often committed). A folder that already has `.horizon/` is still
    added at once without the modal.
  - `src-tauri/src/inspect.rs` (2 tests): `inspect_folder(path)` → exists, has `.horizon/project.json`, git (`.git`
    folder or file), stack from marker files (package.json → Node, Cargo.toml → Rust, pyproject.toml → Python, …) and
    extensions in the folder and its direct subfolders (.tex → LaTeX, .blend → Blender, .kra → Krita, …; skips
    node_modules, target, .git…, at most 2000 entries), and TODO.md / ROADMAP.md (any case, up to 1 MB) with their text.
  - `src/lib/projects/importTodo.ts` (6 tests): `readTodo()` → `- [ ]` lines are tasks (`*`, `+`, `1.` too), indented
    checkboxes their subtasks (deeper ones flattened), other indented lines the description; headings with tasks become
    milestones, tasks before any heading or under a heading that only names the file ("# TODO", "# Roadmap") go in
    "v0.1", groups with the same name merge; code blocks and HTML comments are skipped; `[x]` done, `[/]` in progress,
    `[-]` / `[~]` cancelled; a trailing `{…}` that would read as attributes becomes `(…)`. `importedRoadmapText()` →
    the usual format note + milestones (all done → done, the first other one active from today, the rest planned) with
    IDs; it parses back without issues. `guessType()`: a code stack → Code, else LaTeX / Jupyter → Uni, else art or
    music files → Creative, else Code.
  - Modal: folder art + path (cut off at the start so the folder name shows) + **Change folder**; git / stack pills
    ("No git repo or known project files found" otherwise); name, type, colour; **Roadmap**: Empty roadmap, or Import
    from each file found (summary "6 tasks (1 done) and 2 subtasks in 3 milestones", the milestones listed when picked;
    a file without checkboxes is shown greyed out); preselects the first file with tasks; **Claude Code** switches with
    what each writes. Add project → creates `.horizon/`, lists and opens the project on Overview, then writes the hooks
    / CLAUDE.md block if on (problems show as the page banner).
  - The store's `addFromPicker` uses `inspect_folder`; `confirmPending` takes the roadmap text. While the modal fades
    out it keeps showing the last folder.
  - **Dev-only picker switch:** `VITE_PICK_FOLDER=C:/a|C:/b pnpm tauri dev` answers the folder picker with those
    folders in turn (`pickFolder()` in api.ts; ignored in a release build), so automation can add projects.
  - **Checked in the real app** (test copy, `HORIZON_CONFIG_DIR`, scratch folders): alpha-app (git + package.json +
    Cargo.toml + TODO.md + a ROADMAP.md without checkboxes) showed git · Rust · Node, Code, Import from TODO.md
    preselected, ROADMAP.md greyed out; Change folder → thesis (.tex) showed LaTeX, Uni, only Empty roadmap; → an empty
    folder showed the "nothing found" line, Code; → a folder with `.horizon/` was added at once and opened. Adding
    alpha-app renamed, crimson, rules on: roadmap.md imported exactly as planned, project.json `rule`/`hooks` true,
    CLAUDE.md block + 3 hooks + `.horizon/.gitignore` written, TODO.md byte for byte unchanged. Thesis: empty v0.1,
    type uni, hooks only. Fixed during the check: the path was cut off at the end (every folder looked the same), and
    the path and tags went blank while the modal faded out. `cargo test`: 27. Vitest: 165.
  - **Not checked:** the real Windows folder picker (same `open()` call as before); a folder that can't be read.
  - Note: `pnpm test` also runs the tests in old `.claude/worktrees/*` copies (477 tests); `pnpm vitest run --exclude
    ".claude/**"` runs only this checkout's.
- [x] **Welcome / first launch** (2026-12-15), `src/pages/welcome/Welcome.tsx`:
  - Decided first (all the recommended options): its **own centred page** in place of the Dashboard while no projects
    are listed (no page bar, greeting or empty cards); the **Claude check looks at what Horizon opens**, not only
    `claude --version` (the VS Code extension brings its own Claude Code, so the CLI can be missing while all works);
    no custom path field yet.
  - Glow logo, "Welcome to Horizon", one line, **Add your first project** (sunset), a note on `.horizon/`, and the
    **Claude Code** card: "Ready. Claude opens in VS Code." (or what's missing) + "Change in Settings" + Check again,
    then one row each for VS Code, the Claude Code extension (version) and the `claude` command (version). What counts
    as missing depends on where Claude opens: VS Code needs VS Code + the extension (gold icon and a hint when missing),
    Terminal needs the command; the rest show grey "not needed". The desktop app can't be checked (said so).
  - `src-tauri/src/check.rs` (2 tests): `claude_check` (async, off the main thread): Code.exe (`find_vscode`), the
    newest `anthropic.claude-code-<version>` folder in `~/.vscode/extensions`, `claude` on PATH or in `~/.local/bin`
    (the native installer's folder), `claude --version` without a window, 5 s limit. `src/lib/projects/claudeCheck.ts`
    (3 tests): `checkRows()`, `checkReady()`.
  - **Sidebar box** (was the "Not connected yet" placeholder): "Claude is working" + live dot + "in <project>" (and
    "and N more") while a session is live, click opens that project; otherwise "Claude Code · Opens in VS Code", click
    opens Settings.
- [x] **Global Settings** (2026-12-07), `src/pages/settings/SettingsPage.tsx`, opened from the sidebar or **Ctrl+,**:
  - Decided first (all the recommended options): Claude Code gets **where Claude opens + the prompt template** only
    (no custom claude path or version check yet); a **broken template is saved but warned about**, and the default is
    copied until it's fixed (Reset to default); **Editor only shows the VS Code that was found** (choosing another
    editor comes later); no mockup, same look as the project Settings tab; Ctrl+, works.
  - Shared pieces moved to `src/components/settings.tsx` (Card, Row, TextSetting, Segmented, SettingsMenu,
    SettingsLayout, `useSavedNote()`); the project Settings tab uses them. `--settings-top` sets where the menu sticks
    (104px under the project tabs, 68px on this page).
  - **Claude Code**: VS Code / Claude desktop app / Terminal (saved as `settings.claudeApp`, same as the Start Claude
    menu, which still works and stays in sync) with a line on what each does, red when VS Code isn't found. **Task
    prompt**: text box (saves on leaving it or Enter, Esc puts it back), `{id}` / `{title}` / `{milestone}` buttons that
    type at the cursor, a red note when it can't be used, live preview with a sample task. Saved as
    `settings.promptTemplate`; empty or the default itself removes the key.
  - `src/lib/projects/prompt.ts` (7 tests, the old one moved from save.test.ts): `DEFAULT_PROMPT_TEMPLATE`,
    `promptTemplateIssue()` (empty, an unknown `{…}`, or no `{id}`), `claudePrompt(task, template)` (one line, `'` →
    `’` in the title and milestone). `taskPrompt()` in store/claude.ts uses the saved template; the drawer's Copy
    prompt / Work on it and the Overview's Work on it pass the task's milestone. `saveSettings()` changes
    `config.settings` keeping every other field (setClaudeApp uses it).
  - **Editor**: "VS Code" + the Code.exe path (`vscode_path` in claude.rs; `find_vscode_in()` takes PATH and env so it
    can be tested, 1 test). **Shortcuts**: the ones that work today (Ctrl+,, Esc, undo/redo, Alt+arrows). N and
    Ctrl+1…9 from SPEC 8 aren't built yet, so they aren't listed. **About**: logo, version from tauri.conf.json.
  - Project Settings → Claude integration → "Where Claude opens" now links here ("change it in Settings").
  - **Fixed** while checking: a page opened with the last page's scroll (Settings opened at About after scrolling a
    project's Settings); App.tsx now scrolls the main column to the top when the page or project changes.
  - **Checked in the real app** (test copy with `HORIZON_CONFIG_DIR`, config.json with made-up extra fields): Ctrl+,
    from the Dashboard; picking the desktop app saved `claudeApp` and kept the extra fields; a template without `{id}`
    was saved with the red note and the default in the preview; the `{id}` button typed at the cursor and the note
    went; the drawer's Copy prompt copied "Please work on Alpha app open task 22 in v0.1. Task #t22"; Esc put the saved
    text back without saving; Reset to default removed the key; Terminal picked in the Start Claude menu showed here;
    the link from project Settings; the project Settings tab looks and scrolls as before. `cargo test`: 25. Vitest: 159.
  - **Not checked:** Start Claude / Work on it actually opening an app (same code as before); a machine without VS Code
    (the red notes).
- [x] **Empty states for every Dashboard card** (2026-12-15). Decided: the same compact grey box, clearer words, and
  **one action** where it helps (`EmptyBox.tsx`); no due-date nudges.
  - Focus card, milestone without tasks: **Add a task** opens the project's Roadmap list with the add field open at the
    bottom of that milestone (`showAddTask()` in store/roadmapView.ts).
  - Tasks completed, nothing done in 13 weeks: the chart stays, faint (35%), without crosshair or tooltip, with "Each
    week's finished tasks show up here, yours and Claude's." over it.
  - Recent activity: All / You → "Open <project>'s roadmap" (the Focus project, else the first active one); Claude →
    **Turn on** when an active project doesn't log sessions (same button as Overview), else **Start Claude in
    <project>** (a problem opens the project so its banner shows).
  - Due soon and Your projects keep their lines.
  - The old "Add your first project" card in Dashboard.tsx is gone (Welcome replaces it).
- [x] **Checked in the real app** (test copy, `HORIZON_CONFIG_DIR`, `VITE_PICK_FOLDER`): Welcome with the check all
  green on this PC (VS Code, extension v2.1.346, `claude` v2.1.319); Add your first project → modal → added; Dashboard
  with one empty project: every empty state as above; Claude tab showed Turn on (logging off), and after it Start
  Claude (not clicked: it opens VS Code); Add a task opened the Roadmap with the field open; a session appended to
  log.jsonl turned the sidebar box into "Claude is working in fresh" without a click, clicking it opened the project,
  and a session_end put it back. Fixed during the check: the faint chart still showed its tooltip ("This week · Claude
  0 · You 0") under the line. `cargo test`: 29. Vitest: 168.
  - **Not checked:** the check's "missing" rows on a PC without VS Code / the extension / the CLI (covered by tests);
    Terminal or desktop as the chosen app on Welcome.
  - Note: the dev test window opens in front, which pauses background automation; bring another window forward first
    (`(New-Object -ComObject WScript.Shell).AppActivate('Claude')`).

## How to run
- `pnpm tauri dev`: the desktop app. `pnpm dev`: the UI only, in a browser at http://localhost:1420.
- `pnpm test`: parser and Dashboard tests. `pnpm typecheck`: TypeScript for the app, tests and Vite config.
  `cargo test` in `src-tauri/`: file command tests.
- **Trying things without touching your real project list:** set `HORIZON_CONFIG_DIR` to another folder and Horizon
  reads/writes `config.json` there. To run a second copy next to an open `pnpm tauri dev`, also give it its own port and
  build folder: `CARGO_TARGET_DIR=<folder> HORIZON_CONFIG_DIR=<folder> pnpm tauri dev --config '{"build":{"devUrl":"http://localhost:1430","beforeDevCommand":"pnpm vite --port 1430 --strictPort --bypass-lock"}}'`.
- **Adding projects by automation:** the Windows folder picker can't be driven, so start the dev app with
  `VITE_PICK_FOLDER=C:/a|C:/b` (dev only) and each Add project / Change folder gets the next folder in the list.
- **Vitest 5 needs Node 22+.** nvm is on Node 20.19 here, so `pnpm test` fails with `Map.groupBy is not a function`
  until you run `nvm use 22.14.0`.

## Still open
- Which MVP features matter most (no preference yet; currently all of v0.1 in the spec).
