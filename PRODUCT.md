# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(Desktop app built with Tauri 2: a web UI in a native window on Windows. Desktop-only, no mobile layout.)

## Stack

Tauri 2 + React + TypeScript + Vite + Tailwind CSS + shadcn/ui (Radix primitives, lucide-react icons). Screens are designed first as static HTML mockups in `design/` that use shadcn's token names, then moved into React.

## Users

One person: the author, a uni student/hobby developer working on several personal projects on their own Windows PC with Claude Code. Their job is to see where each project stands, choose what to work on next, and hand tasks to Claude without losing track. Horizon is a personal tool, so it can assume the user knows how it works.

Problems it must solve (confirmed 2026-12-01):
1. Forgetting where they left off when returning to a project.
2. Too many projects to keep track of at once.
3. Not seeing what Claude changed or finished.

Projects are of every kind: coding projects (git repos), uni work (assignments, thesis, reports; may not use git), and creative/other folders. Features must not assume a project is code or a git repo.

Decided (2026-12-01): Claude talks to Horizon through **Claude Code only** in v0.1 (roadmap file edits + hooks). An in-app chat panel is a later option (v0.2).

Undecided: which MVP features matter most (the user had no preference).

## Product Purpose

Horizon is a local desktop app that turns folders on disk into projects with a roadmap (milestones → tasks → subtasks) and an activity history. It succeeds when opening Horizon tells the user what to do next in a few seconds, and when progress stays up to date because Claude updates the roadmap while it works.

## Positioning

The roadmap lives as plain Markdown inside each project folder (`.horizon/roadmap.md`), so Claude Code reads and edits it directly. Claude Code hooks record each Claude session in the project's activity. Horizon shows the work of the user and Claude in one place, not a to-do list that someone has to keep updated by hand.

## Operating Context

- Used day-to-day next to Claude Code, which runs in VS Code (the extension) or the Claude desktop app.
- Data lives in `.horizon/` per project (`project.json`, `roadmap.md`, `log.jsonl`); the global project list is in `%APPDATA%/Horizon/config.json`.
- "Work on this in VS Code" opens the project in VS Code with a new Claude tab and copies the task prompt to the clipboard (it never types the prompt in for you).
- Full feature spec: `docs/SPEC.md`.

## Capabilities and Constraints

- MVP pages: Welcome, Dashboard, Project Overview, Roadmap (List + Board), Activity, Project Settings, Settings; plus the Task drawer and Add Project modal.
- Fully local: no accounts, no cloud sync, single user.
- Dark theme only in the MVP.
- Must never corrupt a user's `roadmap.md`, `CLAUDE.md` or `.claude/settings.local.json`.

## Brand Commitments

- Name: **Horizon**.
- Logo: an eclipse ring cut by a glowing horizon line (`src/assets/horizon-logo.svg`).
- Palette (binding): True Eclipse, from `idea/design-idea/palette.png`: core #FFF6EA, gold #FFC174, ember #E16235, crimson #A12032, wine #7A1240, black #000000, night #120818.
- Binding style direction from the user: minimal and flat, **almost-black background**, not glassy. The gradient appears only on a few important elements.

## Evidence on Hand

- Design references the user likes: `idea/design-idea/*.jpg` (dark dashboards; the user rejected their glassy treatment).
- No real project data yet; mockups use plausible sample projects.

## Product Principles

1. **Next action first.** Every screen answers "what should I do now?" before anything else.
2. **Files are the truth.** The UI reflects what's on disk and never hides or breaks it.
3. **Claude's work is visible.** It's always clear what Claude changed and when.
4. **Calm by default.** Little color, little motion; emphasis is rare so it means something.
