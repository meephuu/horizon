<img src="public/horizon.svg" width="72" alt="">

# Horizon

A free Windows app that turns folders on your PC into projects with a roadmap. Claude Code ticks off tasks as it works,
and you see where you left off.

![Horizon's dashboard with four example projects](docs/images/dashboard.webp)

## What it does

- **A roadmap in your folder.** Each project's milestones and tasks are a Markdown file, `.horizon/roadmap.md`. Edit it
  in Horizon, by hand, or let Claude Code do it: every change shows up right away.
- **List, Board and Timeline.** Three views of the same roadmap.
- **Activity.** Each Claude Code session with the tasks it ticked and the files it edited, next to your own changes and
  your git commits.
- **Work on it.** Opens Claude Code in your project, with a prompt for the task on your clipboard to paste.
- **Notes.** Keep the reasons behind your choices where Claude can read them too.
- **Dashboard, My tasks and Ctrl+K** to get around all your projects.

There's no account and no cloud: Horizon itself sends nothing anywhere.

## Install

1. Download `Horizon_1.0.0_x64-setup.exe` from the [latest release](https://github.com/meephuu/horizon/releases/latest).
2. Run it. It installs for your user only, so it doesn't need an administrator.

The installer isn't signed yet, so Windows may say **"Windows protected your PC"**. Choose **More info**, then
**Run anyway**.

You need Windows 10 or 11 (64-bit). To work with Claude, you also need
[Claude Code](https://claude.com/claude-code): in VS Code, in the Claude desktop app, or in a terminal. Horizon works as a
plain project manager without it. There are no automatic updates yet: to update, download the new installer and run it.

## What Horizon writes to your folders

| Where | What | When |
| --- | --- | --- |
| `.horizon/` | The roadmap, notes, project details and activity log | When you add a project |
| `.claude/settings.local.json` | Hooks that log when Claude Code starts, edits a file and stops. File names and line counts only, never the contents | While "Log Claude's sessions" is on |
| `CLAUDE.md` | A short block that tells Claude about the roadmap | Only if you turn it on |
| `~/.claude/skills/horizon/` | A skill that teaches Claude the roadmap format | Only if you install it in Settings |

**Uninstalling** takes the hooks out of the projects in your list. Your `.horizon/` folders, the `CLAUDE.md` block and the
skill stay. To remove them too, use **Delete Horizon data** in each project's settings, and **Remove** next to the skill in
Settings, before you uninstall.

## Build it yourself

You need Node.js 22 or newer, [pnpm](https://pnpm.io), and Rust with the
[Tauri prerequisites](https://tauri.app/start/prerequisites/).

```sh
pnpm install
pnpm tauri dev      # run the app
pnpm test           # tests for the UI
pnpm tauri build    # make the installer
```

The Rust tests run with `cargo test` in `src-tauri/`. [docs/SPEC.md](docs/SPEC.md) describes how everything works.

## License

[MIT](LICENSE). Horizon is an independent project, not made by Anthropic. Claude and Claude Code are trademarks of Anthropic.
