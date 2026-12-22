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
            Ok(()) => {
                // Don't leave the .claude folder behind when nothing else is in it (remove_dir refuses a folder with
                // files). A linked folder is the user's own arrangement, so it stays.
                if let Some(dir) = file.parent().filter(|dir| !dir.is_symlink()) {
                    let _ = fs::remove_dir(dir);
                }
                Ok(())
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(format!("Can't delete {}: {e}", file.display())),
        },
    }
}

// ── Horizon's Claude skill (SPEC 4.5) ──────────────────────────────────────
// A personal skill, so it lives in Claude Code's own folder, not in a project. The UI decides what it
// says and whether it may be replaced (src/lib/projects/skill.ts).

/// `~/.claude/skills/horizon/SKILL.md`, or in `CLAUDE_CONFIG_DIR` when that's set (as Claude Code does).
fn skill_file_in(env: impl Fn(&str) -> Option<std::ffi::OsString>) -> Result<PathBuf, String> {
    let set = |var: &str| env(var).filter(|v| !v.is_empty()).map(PathBuf::from);
    let claude = set("CLAUDE_CONFIG_DIR")
        .or_else(|| set(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(|home| home.join(".claude")))
        .ok_or("Can't find your home folder.")?;
    Ok(claude.join("skills").join("horizon").join("SKILL.md"))
}

#[derive(serde::Serialize)]
pub struct InstalledSkill {
    path: String,
    /// None when it isn't installed.
    text: Option<String>,
}

#[tauri::command(async)]
pub fn read_claude_skill() -> Result<InstalledSkill, String> {
    let file = skill_file_in(|var| std::env::var_os(var))?;
    Ok(InstalledSkill { text: read_optional(&file)?, path: file.to_string_lossy().to_string() })
}

/// Writes the skill (`text: None` removes it), only if it still has `expected`. With `recycle`, the copy
/// that's there now goes to the Recycle Bin instead of being overwritten or deleted.
#[tauri::command(async)]
pub fn write_claude_skill(text: Option<String>, expected: Option<String>, recycle: bool) -> Result<(), String> {
    write_skill(&skill_file_in(|var| std::env::var_os(var))?, text, expected, recycle)
}

fn write_skill(file: &Path, text: Option<String>, expected: Option<String>, recycle: bool) -> Result<(), String> {
    if read_optional(file)? != expected {
        return Err("The skill changed while Horizon was updating it. Try again.".into());
    }
    if recycle && expected.is_some() {
        trash::delete(file).map_err(|e| format!("Couldn't move the old skill to the Recycle Bin: {e}"))?;
    }
    let dir = file.parent().ok_or("Can't find the skill's folder.")?;
    match text {
        Some(text) => {
            fs::create_dir_all(dir).map_err(|e| format!("Can't create {}: {e}", dir.display()))?;
            crate::files::write_atomic(file, &text)
        }
        None => {
            match fs::remove_file(file) {
                Ok(()) => {}
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
                Err(e) => return Err(format!("Can't delete {}: {e}", file.display())),
            }
            // Only goes when nothing else is in it.
            if !dir.is_symlink() {
                let _ = fs::remove_dir(dir);
            }
            Ok(())
        }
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

/// Whether a VS Code window title ("notes.md - my-app - Visual Studio Code") is about the folder `name`.
fn title_names_folder(title: &str, name: &str) -> bool {
    let parts = |s: &str| format!(" - {} - ", s.trim().trim_start_matches('●').trim_start().to_lowercase());
    parts(title).contains(&parts(name))
}

/// Waits until the front-most VS Code window is the one with `folder` open, then a little longer for it to settle.
/// Gives up after 10 seconds (e.g. a custom window title that leaves the folder out).
fn wait_for_vscode_window(exe: &Path, folder: &Path) {
    let name = folder.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    // Opening the folder brings its window forward, so the title seen before that can be another window's.
    std::thread::sleep(Duration::from_millis(400));
    for _ in 0..50 {
        if front_window_title(exe).is_some_and(|title| title_names_folder(&title, &name)) {
            std::thread::sleep(Duration::from_millis(400));
            return;
        }
        std::thread::sleep(Duration::from_millis(200));
    }
}

/// The title of the front-most window that belongs to the program `exe`, behind other programs' windows or not.
#[cfg(windows)]
fn front_window_title(exe: &Path) -> Option<String> {
    use windows_sys::Win32::Foundation::{CloseHandle, HWND, LPARAM};
    use windows_sys::Win32::System::Threading::{OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION, QueryFullProcessImageNameW};
    use windows_sys::Win32::UI::WindowsAndMessaging::{EnumWindows, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible};

    struct Search {
        exe: String,
        title: Option<String>,
    }

    fn program_of(window: HWND) -> Option<String> {
        let mut pid = 0;
        let mut buffer = [0u16; 1024];
        let mut len = buffer.len() as u32;
        // SAFETY: the pointers are to live locals, `len` is the buffer's length, and the handle is closed once.
        let ok = unsafe {
            GetWindowThreadProcessId(window, &mut pid);
            let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if process.is_null() {
                return None;
            }
            let ok = QueryFullProcessImageNameW(process, 0, buffer.as_mut_ptr(), &mut len);
            CloseHandle(process);
            ok
        };
        (ok != 0).then(|| String::from_utf16_lossy(&buffer[..len as usize]))
    }

    // Windows are listed front to back; returning 0 stops at the first match.
    unsafe extern "system" fn visit(window: HWND, search: LPARAM) -> i32 {
        // SAFETY: `search` is the `&mut Search` passed to EnumWindows below, which is alive until it returns.
        let search = unsafe { &mut *(search as *mut Search) };
        let mut buffer = [0u16; 512];
        // SAFETY: the buffer is a live local and its length is passed along.
        let (visible, len) = unsafe { (IsWindowVisible(window), GetWindowTextW(window, buffer.as_mut_ptr(), buffer.len() as i32)) };
        if visible == 0 || len <= 0 || !program_of(window).is_some_and(|exe| exe.eq_ignore_ascii_case(&search.exe)) {
            return 1;
        }
        search.title = Some(String::from_utf16_lossy(&buffer[..len as usize]));
        0
    }

    let mut search = Search { exe: exe.to_string_lossy().to_string(), title: None };
    // SAFETY: `visit` only runs during this call, while `search` is alive.
    unsafe { EnumWindows(Some(visit), &mut search as *mut Search as LPARAM) };
    search.title
}

#[cfg(not(windows))]
fn front_window_title(_exe: &Path) -> Option<String> {
    None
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
            // The link goes to the VS Code window used last, so wait until that's the project's window.
            // On another thread, so the app doesn't freeze meanwhile.
            std::thread::spawn(move || {
                wait_for_vscode_window(&exe, &folder);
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
        assert_eq!(read_claude_settings(path.clone()).unwrap(), None);
        assert!(!dir.join(".claude").exists(), "the empty .claude folder goes too");

        // With something else in it, only the settings file goes.
        write_claude_settings(path.clone(), Some("{}\n".into()), None).unwrap();
        fs::write(dir.join(".claude").join("notes.md"), "mine").unwrap();
        write_claude_settings(path.clone(), None, Some("{}\n".into())).unwrap();
        assert_eq!(read_claude_settings(path).unwrap(), None);
        assert_eq!(fs::read_to_string(dir.join(".claude").join("notes.md")).unwrap(), "mine");
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn horizon_exe_is_a_plain_forward_slash_path() {
        let exe = horizon_exe().unwrap();
        assert!(!exe.contains('\\') && !exe.starts_with("//?/"), "{exe}");
    }

    #[test]
    fn finds_the_skill_in_claudes_folder() {
        let home = |var: &str| (var == "USERPROFILE" || var == "HOME").then(|| "C:/Users/me".into());
        assert_eq!(skill_file_in(home).unwrap(), PathBuf::from("C:/Users/me/.claude/skills/horizon/SKILL.md"));
        let moved = |var: &str| if var == "CLAUDE_CONFIG_DIR" { Some("D:/claude".into()) } else { home(var) };
        assert_eq!(skill_file_in(moved).unwrap(), PathBuf::from("D:/claude/skills/horizon/SKILL.md"));
        assert!(skill_file_in(|_| None).is_err());
    }

    #[test]
    fn installs_updates_and_removes_the_skill() {
        let dir = temp_dir("skill");
        let file = dir.join("skills").join("horizon").join("SKILL.md");
        write_skill(&file, Some("one".into()), None, false).unwrap();
        assert_eq!(read_optional(&file).unwrap().as_deref(), Some("one"));
        assert!(write_skill(&file, Some("two".into()), Some("else".into()), false).is_err(), "changed in between");
        write_skill(&file, Some("two".into()), Some("one".into()), false).unwrap();
        assert_eq!(read_optional(&file).unwrap().as_deref(), Some("two"));

        // Another file in the skill's folder stays, and so does the folder.
        let extra = file.with_file_name("extra.md");
        fs::write(&extra, "mine").unwrap();
        write_skill(&file, None, Some("two".into()), false).unwrap();
        assert!(!file.exists() && extra.exists());
        fs::remove_file(&extra).unwrap();
        write_skill(&file, None, None, false).unwrap();
        assert!(!file.parent().unwrap().exists());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn knows_a_folders_vscode_window_by_its_title() {
        assert!(title_names_folder("horizon - Visual Studio Code", "horizon"));
        assert!(title_names_folder("● notes.md - Horizon - Visual Studio Code", "horizon"));
        assert!(title_names_folder("a.ts - my - app - Visual Studio Code", "my - app"));
        assert!(!title_names_folder("a.ts - horizon-web - Visual Studio Code", "horizon"));
        assert!(!title_names_folder("Visual Studio Code", "horizon"));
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
