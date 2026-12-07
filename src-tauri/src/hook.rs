// `horizon.exe hook`: the CLI mode Claude Code's hooks run (docs/SPEC.md → 4.3).
// Claude Code passes the hook's JSON on stdin; this appends one event to the project's
// `.horizon/log.jsonl` and exits. A broken Horizon must never break Claude, so it always exits 0,
// never prints to stdout, never panics on bad input, and never creates `.horizon/` itself.

use serde::Serialize;
use serde_json::Value;
use std::fs::OpenOptions;
use std::io::{ErrorKind, Read, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

pub(crate) const HORIZON_DIR: &str = ".horizon";
const LOG_FILE: &str = "log.jsonl";
const GITIGNORE: &str = ".gitignore";

/// Entry point for `horizon.exe hook`. Never returns.
pub fn main() -> ! {
    let mut input = String::new();
    if std::io::stdin().read_to_string(&mut input).is_ok() {
        let project_dir = std::env::var_os("CLAUDE_PROJECT_DIR").filter(|d| !d.is_empty()).map(PathBuf::from);
        let _ = handle(&input, project_dir.as_deref(), SystemTime::now());
    }
    std::process::exit(0)
}

/// Logs one hook call. Returns the line written, or `None` when there was nothing to log
/// (not a Horizon project, an event Horizon doesn't track, unreadable input).
pub(crate) fn handle(input: &str, project_dir: Option<&Path>, now: SystemTime) -> Option<String> {
    let hook: Value = serde_json::from_str(input).ok()?;
    let start = project_dir.map(Path::to_path_buf).or_else(|| hook.get("cwd")?.as_str().map(PathBuf::from))?;
    let root = find_project(&start)?;
    let line = event(&hook, &root, now)?;
    append(&root.join(HORIZON_DIR), &line).ok()?;
    Some(line)
}

/// The nearest folder (this one or one above) with `.horizon/project.json`.
fn find_project(start: &Path) -> Option<PathBuf> {
    start.ancestors().find(|dir| dir.join(HORIZON_DIR).join("project.json").is_file()).map(Path::to_path_buf)
}

/// One line of `log.jsonl` written by a hook (SPEC 3.1), fields in this order.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct LogEvent<'a> {
    ts: String,
    source: &'static str,
    #[serde(rename = "type")]
    kind: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    session_id: Option<&'a str>,
    /// session_start: startup | resume | clear | compact. session_end: clear | logout | prompt_input_exit | other …
    #[serde(skip_serializing_if = "Option::is_none")]
    how: Option<&'a str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    path: Option<String>,
    /// file_changed: lines added and removed by the edit, when Claude Code says (counts only, never the lines).
    #[serde(skip_serializing_if = "Option::is_none")]
    added: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    removed: Option<u64>,
}

/// The log line for a hook call (no newline), or `None` for events Horizon doesn't log.
fn event(hook: &Value, root: &Path, now: SystemTime) -> Option<String> {
    let text = |key: &str| hook.get(key).and_then(Value::as_str).filter(|s| !s.is_empty());
    let mut out = LogEvent {
        ts: iso_time(now),
        source: "claude",
        kind: "",
        session_id: text("session_id"),
        how: None,
        path: None,
        added: None,
        removed: None,
    };
    match text("hook_event_name")? {
        "SessionStart" => (out.kind, out.how) = ("session_start", text("source")),
        "SessionEnd" => (out.kind, out.how) = ("session_end", text("reason")),
        "PostToolUse" => {
            // Only the path is kept. The hook input also carries the whole file before the edit,
            // which must never end up in the log.
            let file = hook.get("tool_input")?.get("file_path")?.as_str()?;
            out.kind = "file_changed";
            out.path = Some(relative_path(root, Path::new(file)));
            if let Some((added, removed)) = line_counts(hook) {
                (out.added, out.removed) = (Some(added), Some(removed));
            }
        }
        _ => return None,
    }
    serde_json::to_string(&out).ok()
}

/// Lines added and removed by an Edit / MultiEdit / Write, from the hook's `tool_response`: the `+` and `-`
/// lines of its `structuredPatch`, or every line of a newly created file. `None` when it doesn't say.
fn line_counts(hook: &Value) -> Option<(u64, u64)> {
    let response = hook.get("tool_response")?;
    let patch = response.get("structuredPatch").and_then(Value::as_array);
    if let Some(hunks) = patch.filter(|h| !h.is_empty()) {
        let (mut added, mut removed) = (0, 0);
        for line in hunks.iter().filter_map(|h| h.get("lines")?.as_array()).flatten().filter_map(Value::as_str) {
            match line.as_bytes().first() {
                Some(b'+') => added += 1,
                Some(b'-') => removed += 1,
                _ => {}
            }
        }
        return Some((added, removed));
    }
    if response.get("type").and_then(Value::as_str) == Some("create") {
        let content = hook.get("tool_input")?.get("content")?.as_str()?;
        return Some((content.lines().count() as u64, 0));
    }
    // An edit that changed nothing comes with an empty patch.
    patch.map(|_| (0, 0))
}

/// `file` relative to the project with forward slashes (`src/App.tsx`), or the whole path with
/// forward slashes when it's outside the project. Claude Code writes `c:\…` while Horizon may know
/// the project as `C:/…`, so the drive and folder names are compared without case.
fn relative_path(root: &Path, file: &Path) -> String {
    let norm = |p: &Path| p.to_string_lossy().replace('\\', "/");
    let (root_s, file_s) = (norm(root), norm(file));
    let prefix = format!("{}/", root_s.trim_end_matches('/'));
    match file_s.get(..prefix.len()) {
        Some(head) if head.eq_ignore_ascii_case(&prefix) => file_s[prefix.len()..].to_string(),
        _ => file_s,
    }
}

/// Appends one line to `.horizon/log.jsonl`.
fn append(horizon: &Path, line: &str) -> std::io::Result<()> {
    append_lines(horizon, &[line.to_string()])
}

/// Appends lines to `.horizon/log.jsonl` in a single write. The first time, it also makes sure
/// git ignores the log (`.horizon/.gitignore`, decided 2026-12-06).
pub(crate) fn append_lines(horizon: &Path, lines: &[String]) -> std::io::Result<()> {
    let log = horizon.join(LOG_FILE);
    if !log.exists() {
        ensure_gitignore(horizon)?;
    }
    let text: String = lines.iter().map(|l| format!("{l}\n")).collect();
    let mut file = OpenOptions::new().create(true).append(true).open(log)?;
    file.write_all(text.as_bytes())
}

/// Creates `.horizon/.gitignore` listing `log.jsonl` if there isn't one. An existing file is left
/// alone, so a choice made by hand sticks. The project's own `.gitignore` is never touched.
pub(crate) fn ensure_gitignore(horizon: &Path) -> std::io::Result<()> {
    match OpenOptions::new().write(true).create_new(true).open(horizon.join(GITIGNORE)) {
        Ok(mut f) => f.write_all(b"# Written by Horizon: Claude's activity log stays on this computer.\nlog.jsonl\n"),
        Err(e) if e.kind() == ErrorKind::AlreadyExists => Ok(()),
        Err(e) => Err(e),
    }
}

/// `2026-12-06T15:49:39.868Z` (UTC). No date crate needed for this one format.
fn iso_time(now: SystemTime) -> String {
    let ms = now.duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0);
    let (days, rest) = (ms.div_euclid(86_400_000), ms.rem_euclid(86_400_000));
    // Days since 1970-01-01 → year, month, day (Howard Hinnant's civil_from_days).
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    let (h, m, s, milli) = (rest / 3_600_000, rest / 60_000 % 60, rest / 1000 % 60, rest % 1000);
    format!("{year:04}-{month:02}-{day:02}T{h:02}:{m:02}:{s:02}.{milli:03}Z")
}

/// Makes sure git ignores the project's log (called when the hooks are turned on).
#[tauri::command]
pub fn ignore_claude_log(path: String) -> Result<(), String> {
    let horizon = PathBuf::from(&path).join(HORIZON_DIR);
    if !horizon.is_dir() {
        return Err(format!("{path} has no .horizon folder."));
    }
    ensure_gitignore(&horizon).map_err(|e| format!("Can't write .horizon/.gitignore: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::fs;
    use std::time::Duration;

    fn temp_project(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("horizon-test-hook-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join(HORIZON_DIR)).unwrap();
        fs::write(dir.join(HORIZON_DIR).join("project.json"), "{}").unwrap();
        dir
    }

    fn at(secs: u64) -> SystemTime {
        UNIX_EPOCH + Duration::from_millis(secs * 1000 + 868)
    }

    fn log(dir: &Path) -> String {
        fs::read_to_string(dir.join(HORIZON_DIR).join(LOG_FILE)).unwrap_or_default()
    }

    #[test]
    fn formats_utc_times() {
        assert_eq!(iso_time(UNIX_EPOCH), "1970-01-01T00:00:00.000Z");
        assert_eq!(iso_time(at(1_796_572_179)), "2026-12-06T15:49:39.868Z");
        assert_eq!(iso_time(at(951_782_400)), "2000-02-29T00:00:00.868Z");
    }

    #[test]
    fn logs_a_session_and_an_edit() {
        let dir = temp_project("session");
        let cwd = dir.to_string_lossy().to_string();
        // Claude Code sends a lower-case drive letter and backslashes.
        let file = format!("{}\\src\\App.tsx", cwd.replace('/', "\\").to_lowercase());
        let start = json!({"session_id": "abc", "cwd": cwd, "hook_event_name": "SessionStart", "source": "startup"});
        let edit = json!({"session_id": "abc", "cwd": cwd, "hook_event_name": "PostToolUse", "tool_name": "Edit",
            "tool_input": {"file_path": file}, "tool_response": {"originalFile": "SECRET CONTENTS",
            "structuredPatch": [{"oldStart": 1, "lines": [" keep", "-old SECRET", "+new", "+newer"]}]}});
        let end = json!({"session_id": "abc", "cwd": cwd, "hook_event_name": "SessionEnd", "reason": "other"});
        for (i, hook) in [start, edit, end].iter().enumerate() {
            assert!(handle(&hook.to_string(), None, at(1_796_572_179 + i as u64)).is_some());
        }
        assert_eq!(
            log(&dir),
            concat!(
                r#"{"ts":"2026-12-06T15:49:39.868Z","source":"claude","type":"session_start","sessionId":"abc","how":"startup"}"#, "\n",
                r#"{"ts":"2026-12-06T15:49:40.868Z","source":"claude","type":"file_changed","sessionId":"abc","path":"src/App.tsx","added":2,"removed":1}"#, "\n",
                r#"{"ts":"2026-12-06T15:49:41.868Z","source":"claude","type":"session_end","sessionId":"abc","how":"other"}"#, "\n",
            )
        );
        assert!(fs::read_to_string(dir.join(HORIZON_DIR).join(GITIGNORE)).unwrap().contains("\nlog.jsonl\n"));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn finds_the_project_from_a_subfolder_and_prefers_claude_project_dir() {
        let dir = temp_project("sub");
        let sub = dir.join("src").join("deep");
        fs::create_dir_all(&sub).unwrap();
        let hook = json!({"session_id": "s", "cwd": sub, "hook_event_name": "SessionStart"});
        assert!(handle(&hook.to_string(), None, at(0)).is_some());
        let elsewhere = json!({"session_id": "s", "cwd": "Z:/nowhere", "hook_event_name": "SessionEnd"});
        assert!(handle(&elsewhere.to_string(), Some(&sub), at(1)).is_some());
        assert_eq!(log(&dir).lines().count(), 2);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn keeps_paths_outside_the_project_whole() {
        assert_eq!(relative_path(Path::new("C:/a/proj"), Path::new("c:\\a\\proj\\x\\y.md")), "x/y.md");
        assert_eq!(relative_path(Path::new("C:/a/proj"), Path::new("C:\\a\\project2\\y.md")), "C:/a/project2/y.md");
        assert_eq!(relative_path(Path::new("C:/a/proj/"), Path::new("C:/a/proj/y.md")), "y.md");
    }

    #[test]
    fn ignores_what_it_cannot_log() {
        let dir = temp_project("ignore");
        let cwd = dir.to_string_lossy().to_string();
        for input in [
            "not json".to_string(),
            json!({"cwd": cwd, "hook_event_name": "UserPromptSubmit"}).to_string(),
            json!({"cwd": cwd, "hook_event_name": "PostToolUse", "tool_input": {}}).to_string(),
            json!({"hook_event_name": "SessionStart"}).to_string(),
        ] {
            assert_eq!(handle(&input, None, at(0)), None, "{input}");
        }
        assert_eq!(log(&dir), "");
        // A folder that isn't a Horizon project gets nothing, not even a .horizon folder.
        let plain = std::env::temp_dir().join(format!("horizon-test-hook-plain-{}", std::process::id()));
        fs::create_dir_all(&plain).unwrap();
        let hook = json!({"cwd": plain, "hook_event_name": "SessionStart"});
        assert_eq!(handle(&hook.to_string(), None, at(0)), None);
        assert!(!plain.join(HORIZON_DIR).exists());
        fs::remove_dir_all(dir).unwrap();
        fs::remove_dir_all(plain).unwrap();
    }

    #[test]
    fn leaves_an_existing_gitignore_alone() {
        let dir = temp_project("gitignore");
        fs::write(dir.join(HORIZON_DIR).join(GITIGNORE), "mine\n").unwrap();
        ignore_claude_log(dir.to_string_lossy().to_string()).unwrap();
        assert_eq!(fs::read_to_string(dir.join(HORIZON_DIR).join(GITIGNORE)).unwrap(), "mine\n");
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn counts_lines_of_edits_and_new_files() {
        let hook = |input: Value, response: Value| json!({"tool_input": input, "tool_response": response});
        let patch = json!([{"lines": [" a", "-b", "+c"]}, {"lines": ["+d", "\\ No newline at end of file"]}]);
        assert_eq!(line_counts(&hook(json!({}), json!({"structuredPatch": patch}))), Some((2, 1)));
        let created = hook(json!({"content": "one
two
three
"}), json!({"type": "create", "structuredPatch": []}));
        assert_eq!(line_counts(&created), Some((3, 0)));
        assert_eq!(line_counts(&hook(json!({}), json!({"type": "update", "structuredPatch": []}))), Some((0, 0)));
        assert_eq!(line_counts(&hook(json!({}), json!({}))), None);
        assert_eq!(line_counts(&json!({})), None);
    }
}
