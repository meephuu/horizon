// The Claude check on the Welcome page (docs/SPEC.md → 5.1). Decided 2026-12-15: check what Horizon actually opens,
// not only `claude --version`, since the VS Code extension brings its own copy of Claude Code and the CLI can be
// missing while everything works. Read-only; nothing is installed or changed.

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct ClaudeCheck {
    /// VS Code's Code.exe, when found.
    vscode: Option<String>,
    /// The newest Claude Code extension in `~/.vscode/extensions`, e.g. "2.1.346".
    extension: Option<String>,
    /// Where the `claude` command is (for the Terminal choice).
    cli: Option<String>,
    /// What `claude --version` printed first, e.g. "2.1.346". None when it didn't answer.
    cli_version: Option<String>,
}

/// "2.1.346" → [2, 1, 346], for comparing versions.
fn version_key(v: &str) -> Vec<u64> {
    v.split('.').map(|p| p.parse().unwrap_or(0)).collect()
}

/// The newest `anthropic.claude-code-<version>[-<platform>]` folder name's version.
fn newest_extension(names: impl IntoIterator<Item = String>) -> Option<String> {
    names
        .into_iter()
        .filter_map(|name| {
            let rest = name.to_ascii_lowercase().strip_prefix("anthropic.claude-code-")?.to_string();
            let version: String = rest.split('-').next()?.to_string();
            version.chars().next()?.is_ascii_digit().then_some(version)
        })
        .max_by_key(|v| version_key(v))
}

fn find_extension(home: &Path) -> Option<String> {
    let dir = home.join(".vscode").join("extensions");
    let names = std::fs::read_dir(dir).ok()?.flatten().filter(|e| e.path().is_dir()).map(|e| e.file_name().to_string_lossy().to_string());
    newest_extension(names)
}

/// `claude` on PATH, else where the native installer puts it (`~/.local/bin`), which an app started from the Start menu
/// may not have on its PATH yet.
fn find_cli(path: Option<std::ffi::OsString>, home: Option<&Path>) -> Option<PathBuf> {
    let names = ["claude.exe", "claude.cmd", "claude"];
    let on_path = path.into_iter().flat_map(|p| std::env::split_paths(&p).collect::<Vec<_>>()).find_map(|dir| {
        names.iter().map(|n| dir.join(n)).find(|f| f.is_file())
    });
    on_path.or_else(|| home.map(|h| h.join(".local").join("bin").join("claude.exe")).filter(|f| f.is_file()))
}

/// Runs `<cli> --version` without a console window, giving up after 5 s.
fn cli_version(cli: &Path) -> Option<String> {
    let mut cmd = Command::new(cli);
    cmd.arg("--version").stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let mut child = cmd.spawn().ok()?;
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) if start.elapsed() < Duration::from_secs(5) => std::thread::sleep(Duration::from_millis(50)),
            _ => {
                let _ = child.kill();
                return None;
            }
        }
    }
    let out = child.wait_with_output().ok()?;
    let text = String::from_utf8_lossy(&out.stdout);
    text.split_whitespace().next().map(str::to_string)
}

/// Is VS Code there, with the Claude Code extension, and is the `claude` command there (and which version)?
/// Runs off the main thread: `claude --version` can take a moment.
#[tauri::command(async)]
pub fn claude_check() -> ClaudeCheck {
    let home = std::env::var_os("USERPROFILE").map(PathBuf::from);
    let cli = find_cli(std::env::var_os("PATH"), home.as_deref());
    ClaudeCheck {
        vscode: crate::claude::find_vscode().map(|p| p.to_string_lossy().to_string()),
        extension: home.as_deref().and_then(find_extension),
        cli_version: cli.as_deref().and_then(cli_version),
        cli: cli.map(|p| p.to_string_lossy().to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn picks_the_newest_extension() {
        let names = [
            "anthropic.claude-code-2.1.9-win32-x64",
            "anthropic.claude-code-2.1.346-win32-x64",
            "ms-python.python-2025.1.0",
            "anthropic.claude-code-latest",
            "Anthropic.claude-code-2.0.100",
        ]
        .map(String::from);
        assert_eq!(newest_extension(names).as_deref(), Some("2.1.346"));
        assert_eq!(newest_extension(Vec::<String>::new()), None);
    }

    #[test]
    fn finds_the_cli_on_path_or_in_local_bin() {
        let dir = std::env::temp_dir().join(format!("horizon-test-cli-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let bin = dir.join("bin");
        let local = dir.join(".local").join("bin");
        std::fs::create_dir_all(&bin).unwrap();
        std::fs::create_dir_all(&local).unwrap();
        std::fs::write(local.join("claude.exe"), "").unwrap();

        // Not on PATH: the installer's folder under home.
        assert_eq!(find_cli(Some(bin.clone().into_os_string()), Some(&dir)), Some(local.join("claude.exe")));
        // On PATH wins.
        std::fs::write(bin.join("claude.cmd"), "").unwrap();
        assert_eq!(find_cli(Some(bin.clone().into_os_string()), Some(&dir)), Some(bin.join("claude.cmd")));
        assert_eq!(find_cli(None, None), None);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
