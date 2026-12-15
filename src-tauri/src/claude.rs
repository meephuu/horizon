// Claude Code integration, part 3a (docs/SPEC.md → 4.1, 4.2): the project's CLAUDE.md, and opening
// Claude for a project in VS Code, the Claude desktop app or a terminal.
// As in files.rs, the UI decides what CLAUDE.md should say; Rust only reads and writes the text.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

const CLAUDE_MD: &str = "CLAUDE.md";

/// The path as Windows tools expect it (Horizon stores forward slashes).
fn native(path: &str) -> PathBuf {
    if cfg!(windows) { PathBuf::from(path.replace('/', "\\")) } else { PathBuf::from(path) }
}

fn project_folder(path: &str) -> Result<PathBuf, String> {
    let folder = native(path);
    if folder.is_dir() { Ok(folder) } else { Err(format!("The folder {path} doesn't exist.")) }
}

fn read_optional(path: &Path) -> Result<Option<String>, String> {
    match fs::read_to_string(path) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("Can't read {}: {e}", path.display())),
    }
}

// ── CLAUDE.md ──────────────────────────────────────────────────────────────

/// The project's CLAUDE.md, or `None` when there isn't one.
#[tauri::command(async)]
pub fn read_claude_md(path: String) -> Result<Option<String>, String> {
    read_optional(&project_folder(&path)?.join(CLAUDE_MD))
}

/// Writes CLAUDE.md (`text: None` deletes it), but only if it still has the text Horizon just read
/// (`expected`), so an edit made in between is never lost.
#[tauri::command]
pub fn write_claude_md(path: String, text: Option<String>, expected: Option<String>) -> Result<(), String> {
    let file = project_folder(&path)?.join(CLAUDE_MD);
    if read_optional(&file)? != expected {
        return Err("CLAUDE.md changed while Horizon was updating it. Try again.".into());
    }
    match text {
        Some(text) => crate::files::write_atomic(&file, &text),
        None => match fs::remove_file(&file) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(format!("Can't delete {}: {e}", file.display())),
        },
    }
}

// ── Hooks: .claude/settings.local.json (SPEC 4.3) ──────────────────────────
// The UI merges Horizon's hooks into the JSON (src/lib/projects/claudeHooks.ts); Rust only reads
// and writes the text, with the same changed-in-between check as CLAUDE.md.

fn settings_file(path: &str) -> Result<PathBuf, String> {
    Ok(project_folder(path)?.join(".claude").join("settings.local.json"))
}

/// The project's `.claude/settings.local.json`, or `None` when there isn't one.
#[tauri::command(async)]
pub fn read_claude_settings(path: String) -> Result<Option<String>, String> {
    read_optional(&settings_file(&path)?)
}

/// Writes `.claude/settings.local.json` (`text: None` deletes it), only if it still has `expected`.
#[tauri::command]
pub fn write_claude_settings(path: String, text: Option<String>, expected: Option<String>) -> Result<(), String> {
    let file = settings_file(&path)?;
    if read_optional(&file)? != expected {
        return Err(".claude/settings.local.json changed while Horizon was updating it. Try again.".into());
    }
    match text {
        Some(text) => {
            if let Some(dir) = file.parent() {
                fs::create_dir_all(dir).map_err(|e| format!("Can't create the .claude folder: {e}"))?;
            }
            crate::files::write_atomic(&file, &text)
        }
        None => match fs::remove_file(&file) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(format!("Can't delete {}: {e}", file.display())),
        },
    }
}

/// This running `horizon.exe`, with forward slashes (hooks run through Git Bash on Windows).
#[tauri::command(async)]
pub fn horizon_exe() -> Result<String, String> {
    let exe = std::env::current_exe().map_err(|e| format!("Can't find horizon.exe: {e}"))?;
    let exe = exe.canonicalize().unwrap_or(exe);
    let text = exe.to_string_lossy().replace('\\', "/");
    // canonicalize() gives `//?/C:/…`, which Git Bash can't run.
    Ok(text.strip_prefix("//?/").map(str::to_string).unwrap_or(text))
}

// ── Opening Claude ─────────────────────────────────────────────────────────

/// VS Code's `Code.exe`: next to the `code` command on PATH, or in its usual install folders.
pub(crate) fn find_vscode() -> Option<PathBuf> {
    find_vscode_in(std::env::var_os("PATH"), |var| std::env::var_os(var))
}

/// `find_vscode` with PATH and the other environment variables passed in, so it can be tested.
fn find_vscode_in(path: Option<std::ffi::OsString>, env: impl Fn(&str) -> Option<std::ffi::OsString>) -> Option<PathBuf> {
    let from_path = path.into_iter().flat_map(|p| std::env::split_paths(&p).collect::<Vec<_>>()).find_map(|dir| {
        // `<install>\bin\code.cmd` → `<install>\Code.exe`
        let cmd = dir.join("code.cmd");
        let exe = dir.parent()?.join("Code.exe");
        (cmd.is_file() && exe.is_file()).then_some(exe)
    });
    let usual = || {
        [("LOCALAPPDATA", "Programs\\Microsoft VS Code\\Code.exe"), ("ProgramFiles", "Microsoft VS Code\\Code.exe")]
            .into_iter()
            .filter_map(|(var, rest)| Some(PathBuf::from(env(var)?).join(rest)))
            .find(|exe| exe.is_file())
    };
    from_path.or_else(usual)
}

fn vscode() -> Result<PathBuf, String> {
    find_vscode().ok_or_else(|| "VS Code wasn't found. Install it, or choose Claude desktop or Terminal in Settings.".into())
}

/// Where VS Code was found (shown in Settings), or `None`.
#[tauri::command(async)]
pub fn vscode_path() -> Option<String> {
    find_vscode().map(|exe| exe.to_string_lossy().to_string())
}

fn spawn(cmd: &mut Command, what: &str) -> Result<(), String> {
    cmd.spawn().map(|_| ()).map_err(|e| format!("Couldn't open {what}: {e}"))
}

/// Opens the project folder in VS Code (or brings its window to the front).
#[tauri::command(async)]
pub fn open_in_vscode(path: String) -> Result<(), String> {
    let folder = project_folder(&path)?;
    spawn(Command::new(vscode()?).arg(&folder), "VS Code")
}

/// Opens one of Horizon's files (`project.json`, `roadmap.md`, `log.jsonl`) in VS Code.
#[tauri::command(async)]
pub fn open_horizon_file(path: String, name: String) -> Result<(), String> {
    if !crate::files::HORIZON_FILES.contains(&name.as_str()) {
        return Err(format!("{name} isn't one of Horizon's files."));
    }
    let file = project_folder(&path)?.join(".horizon").join(&name);
    if !file.is_file() {
        return Err(format!(".horizon/{name} doesn't exist yet."));
    }
    spawn(Command::new(vscode()?).arg(&file), "VS Code")
}

/// Opens Claude Code for the project. Never types a prompt in for you.
/// - `vscode`: the folder in VS Code, then a new Claude tab in that window (the extension's link).
/// - `desktop`: the Claude desktop app's new-session page (it can't be told the folder).
/// - `terminal`: Windows Terminal (or PowerShell) running `claude` in the folder.
#[tauri::command(async)]
pub fn open_claude(path: String, app: String) -> Result<(), String> {
    let folder = project_folder(&path)?;
    match app.as_str() {
        "vscode" => {
            let exe = vscode()?;
            spawn(Command::new(&exe).arg(&folder), "VS Code")?;
            // The link goes to the VS Code window in front, so give the project's window a moment to
            // open first. On another thread, so the app doesn't freeze meanwhile.
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(600));
                let _ = Command::new(&exe).args(["--open-url", "--", "vscode://anthropic.claude-code/open"]).spawn();
            });
            Ok(())
        }
        "desktop" => tauri_plugin_opener::open_url("claude://code/new", None::<&str>)
            .map_err(|e| format!("Couldn't open the Claude app: {e}. Is Claude desktop installed?")),
        "terminal" => {
            let dir = folder.to_string_lossy().to_string();
            let wt = Command::new("wt.exe").args(["-d", &dir, "powershell", "-NoExit", "-Command", "claude"]).spawn();
            if wt.is_ok() {
                return Ok(());
            }
            let mut ps = Command::new("powershell");
            ps.args(["-NoExit", "-Command", "claude"]).current_dir(&folder);
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                const CREATE_NEW_CONSOLE: u32 = 0x10;
                ps.creation_flags(CREATE_NEW_CONSOLE);
            }
            spawn(&mut ps, "a terminal")
        }
        other => Err(format!("Unknown place to open Claude: {other}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("horizon-test-claude-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn writes_and_deletes_claude_md() {
        let dir = temp_dir("md");
        let path = dir.to_string_lossy().replace('\\', "/");
        assert_eq!(read_claude_md(path.clone()).unwrap(), None);
        write_claude_md(path.clone(), Some("rules".into()), None).unwrap();
        assert_eq!(read_claude_md(path.clone()).unwrap().as_deref(), Some("rules"));
        write_claude_md(path.clone(), None, Some("rules".into())).unwrap();
        assert_eq!(read_claude_md(path).unwrap(), None);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn does_not_overwrite_claude_md_changed_in_between() {
        let dir = temp_dir("changed");
        let path = dir.to_string_lossy().to_string();
        fs::write(dir.join(CLAUDE_MD), "edited by hand").unwrap();
        assert!(write_claude_md(path.clone(), Some("mine".into()), Some("what Horizon read".into())).is_err());
        assert!(write_claude_md(path.clone(), Some("mine".into()), None).is_err());
        assert_eq!(read_claude_md(path).unwrap().as_deref(), Some("edited by hand"));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn writes_settings_local_json_and_its_folder() {
        let dir = temp_dir("settings");
        let path = dir.to_string_lossy().to_string();
        assert_eq!(read_claude_settings(path.clone()).unwrap(), None);
        write_claude_settings(path.clone(), Some("{}\n".into()), None).unwrap();
        assert_eq!(read_claude_settings(path.clone()).unwrap().as_deref(), Some("{}\n"));
        assert!(write_claude_settings(path.clone(), None, Some("other".into())).is_err());
        write_claude_settings(path.clone(), None, Some("{}\n".into())).unwrap();
        assert_eq!(read_claude_settings(path).unwrap(), None);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn horizon_exe_is_a_plain_forward_slash_path() {
        let exe = horizon_exe().unwrap();
        assert!(!exe.contains('\\') && !exe.starts_with("//?/"), "{exe}");
    }

    #[test]
    fn refuses_a_missing_folder() {
        assert!(read_claude_md("Z:/does/not/exist/horizon".into()).is_err());
        assert!(open_claude("Z:/does/not/exist/horizon".into(), "vscode".into()).is_err());
    }

    #[test]
    fn finds_vscode_next_to_the_code_command_or_in_its_usual_folder() {
        let dir = temp_dir("vscode");
        let install = dir.join("VS Code");
        fs::create_dir_all(install.join("bin")).unwrap();
        fs::write(install.join("bin").join("code.cmd"), "").unwrap();
        fs::write(install.join("Code.exe"), "").unwrap();
        let no_env = |_: &str| None;

        // On PATH: bin\code.cmd → Code.exe one folder up.
        let path = std::env::join_paths([dir.join("elsewhere"), install.join("bin")]).unwrap();
        assert_eq!(find_vscode_in(Some(path), no_env), Some(install.join("Code.exe")));

        // A code.cmd without Code.exe next to its folder doesn't count.
        let lone = dir.join("lone").join("bin");
        fs::create_dir_all(&lone).unwrap();
        fs::write(lone.join("code.cmd"), "").unwrap();
        assert_eq!(find_vscode_in(Some(lone.clone().into_os_string()), no_env), None);

        // Not on PATH: %LOCALAPPDATA%\Programs\Microsoft VS Code\Code.exe.
        let local = dir.join("local");
        let usual = local.join("Programs").join("Microsoft VS Code");
        fs::create_dir_all(&usual).unwrap();
        fs::write(usual.join("Code.exe"), "").unwrap();
        let env = |var: &str| (var == "LOCALAPPDATA").then(|| local.clone().into_os_string());
        assert_eq!(find_vscode_in(Some(lone.into_os_string()), env), Some(usual.join("Code.exe")));
        assert_eq!(find_vscode_in(None, no_env), None);

        let _ = fs::remove_dir_all(&dir);
    }

}
