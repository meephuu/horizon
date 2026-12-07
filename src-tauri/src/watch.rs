// Live updates (docs/SPEC.md → 4.4): watches each project's `.horizon/` folder and tells the UI
// when roadmap.md or project.json changed on disk, so the List / Board update while Claude works,
// and when log.jsonl grew (a hook or Horizon wrote to it), so the activity cards follow along.
// Also reads and appends `.horizon/log.jsonl` for the UI (who changed what).

use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::mpsc::{RecvTimeoutError, Sender, channel};
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};

use crate::hook::HORIZON_DIR;

/// Sent to the UI with the project's path (as the UI gave it) when one of its files changed.
pub const CHANGED_EVENT: &str = "project-files-changed";
/// Sent to the UI with the project's path when its log.jsonl changed.
pub const LOG_EVENT: &str = "project-log-changed";
/// Saves come as a burst of events (temp file, rename); wait this long for quiet before telling the UI.
const SETTLE: Duration = Duration::from_millis(120);
const WATCHED_FILES: [&str; 2] = ["roadmap.md", "project.json"];
const LOG_FILE: &str = "log.jsonl";

#[derive(Default)]
pub struct ProjectWatcher(Mutex<Option<RecommendedWatcher>>);

/// A path as a comparable key: forward slashes, lower case, no trailing slash.
fn key(path: &Path) -> String {
    path.to_string_lossy().replace('\\', "/").trim_end_matches('/').to_lowercase()
}

/// The project folder a changed file belongs to and the event to send, if it's one of the watched
/// files in `.horizon/`.
fn project_of(file: &Path) -> Option<(&Path, &'static str)> {
    let name = file.file_name()?.to_str()?;
    let event = if WATCHED_FILES.contains(&name) {
        CHANGED_EVENT
    } else if name == LOG_FILE {
        LOG_EVENT
    } else {
        return None;
    };
    let horizon = file.parent()?;
    (horizon.file_name()? == HORIZON_DIR).then_some(())?;
    Some((horizon.parent()?, event))
}

/// Collects changed projects and sends them to the UI once things have been quiet for `SETTLE`.
fn start_emitter(app: AppHandle) -> Sender<(String, &'static str)> {
    let (tx, rx) = channel::<(String, &'static str)>();
    std::thread::spawn(move || {
        while let Ok(first) = rx.recv() {
            let mut changed = HashSet::from([first]);
            loop {
                match rx.recv_timeout(SETTLE) {
                    Ok(item) => {
                        changed.insert(item);
                    }
                    Err(RecvTimeoutError::Timeout) => break,
                    Err(RecvTimeoutError::Disconnected) => return,
                }
            }
            for (path, event) in changed {
                let _ = app.emit(event, path);
            }
        }
    });
    tx
}

/// Watches these projects (replacing the previous list). Missing folders are skipped quietly.
#[tauri::command]
pub fn watch_projects(app: AppHandle, state: State<ProjectWatcher>, paths: Vec<String>) -> Result<(), String> {
    let names: HashMap<String, String> = paths.iter().map(|p| (key(Path::new(p)), p.clone())).collect();
    let tx = start_emitter(app);
    let mut watcher = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
        let Ok(event) = res else { return };
        if event.kind.is_access() {
            return;
        }
        for file in &event.paths {
            if let Some((project, kind)) = project_of(file) {
                if let Some(name) = names.get(&key(project)) {
                    let _ = tx.send((name.clone(), kind));
                }
            }
        }
    })
    .map_err(|e| format!("Can't watch project files: {e}"))?;
    for path in &paths {
        let dir = PathBuf::from(path).join(HORIZON_DIR);
        if dir.is_dir() {
            // A folder that can't be watched only loses live updates; the window-focus reload still works.
            let _ = watcher.watch(&dir, RecursiveMode::NonRecursive);
        }
    }
    // Dropping the old watcher stops it (and its emitter thread ends with it).
    *state.0.lock().map_err(|_| "The file watcher is broken. Restart Horizon.".to_string())? = Some(watcher);
    Ok(())
}

/// Appends lines (one JSON event each) to the project's `.horizon/log.jsonl`.
#[tauri::command]
pub fn append_log(path: String, lines: Vec<String>) -> Result<(), String> {
    let horizon = PathBuf::from(&path).join(HORIZON_DIR);
    if lines.is_empty() || !horizon.is_dir() {
        return Ok(());
    }
    crate::hook::append_lines(&horizon, &lines).map_err(|e| format!("Can't write .horizon/log.jsonl: {e}"))
}

/// The end of the project's log (at most `max_bytes`, whole lines only), or "" when there's none.
#[tauri::command]
pub fn read_log(path: String, max_bytes: u64) -> Result<String, String> {
    let file = PathBuf::from(&path).join(HORIZON_DIR).join("log.jsonl");
    read_tail(&file, max_bytes).map_err(|e| format!("Can't read .horizon/log.jsonl: {e}"))
}

fn read_tail(file: &Path, max_bytes: u64) -> std::io::Result<String> {
    let mut f = match File::open(file) {
        Ok(f) => f,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(String::new()),
        Err(e) => return Err(e),
    };
    let len = f.metadata()?.len();
    let start = len.saturating_sub(max_bytes);
    f.seek(SeekFrom::Start(start))?;
    let mut bytes = Vec::new();
    f.read_to_end(&mut bytes)?;
    let mut text = String::from_utf8_lossy(&bytes).into_owned();
    if start > 0 {
        // Started mid-line: drop that partial line.
        text = text.split_once('\n').map(|(_, rest)| rest.to_string()).unwrap_or_default();
    }
    Ok(text)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn maps_changed_files_to_their_project() {
        assert_eq!(project_of(Path::new("C:/p/.horizon/roadmap.md")), Some((Path::new("C:/p"), CHANGED_EVENT)));
        assert_eq!(project_of(Path::new("C:/p/.horizon/project.json")), Some((Path::new("C:/p"), CHANGED_EVENT)));
        assert_eq!(project_of(Path::new("C:/p/.horizon/log.jsonl")), Some((Path::new("C:/p"), LOG_EVENT)));
        assert_eq!(project_of(Path::new("C:/p/.horizon/.gitignore")), None);
        assert_eq!(project_of(Path::new("C:/p/.horizon/.roadmap.md.horizon-tmp")), None);
        assert_eq!(project_of(Path::new("C:/p/docs/roadmap.md")), None);
        assert_eq!(key(Path::new("C:\\Users\\Me\\Proj\\")), key(Path::new("c:/users/me/proj")));
    }

    #[test]
    fn appends_and_reads_the_end_of_the_log() {
        let dir = std::env::temp_dir().join(format!("horizon-test-watch-log-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join(HORIZON_DIR)).unwrap();
        let path = dir.to_string_lossy().to_string();
        assert_eq!(read_log(path.clone(), 1000).unwrap(), "");
        append_log(path.clone(), vec!["{\"a\":1}".into(), "{\"b\":22}".into()]).unwrap();
        append_log(path.clone(), vec!["{\"c\":3}".into()]).unwrap();
        assert_eq!(read_log(path.clone(), 1000).unwrap(), "{\"a\":1}\n{\"b\":22}\n{\"c\":3}\n");
        // 12 bytes from the end starts inside `{"b":22}`: that partial line is dropped.
        assert_eq!(read_log(path.clone(), 12).unwrap(), "{\"c\":3}\n");
        assert!(dir.join(HORIZON_DIR).join(".gitignore").is_file());
        fs::remove_dir_all(dir).unwrap();
    }
}
