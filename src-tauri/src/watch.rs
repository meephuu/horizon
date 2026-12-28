// Live updates (docs/SPEC.md → 4.4): looks at each project's `.horizon/` files and tells the UI
// when roadmap.md or project.json changed on disk, so the List / Board update while Claude works,
// and when log.jsonl grew (a hook or Horizon wrote to it), so the activity cards follow along, and when
// notes.md changed, for the Notes tab.
// Also reads and appends `.horizon/log.jsonl` for the UI (who changed what).
//
// Why polling and not a file-system watcher: on Windows a watcher (ReadDirectoryChangesW, used by the
// `notify` crate) keeps a handle open on `.horizon/`, and Windows refuses to rename or move a folder
// while anything inside it is open. So the user couldn't move a project folder (and then Relink it)
// while Horizon was running. Checking four files' size and change time twice a second holds nothing
// open and costs next to nothing.

use std::collections::HashSet;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::mpsc::{RecvTimeoutError, Sender, channel};
use std::time::{Duration, SystemTime};
use tauri::{AppHandle, Emitter, State};

use crate::hook::HORIZON_DIR;

/// Sent to the UI with the project's path (as the UI gave it) when one of its files changed.
pub const CHANGED_EVENT: &str = "project-files-changed";
/// Sent to the UI with the project's path when its log.jsonl changed.
pub const LOG_EVENT: &str = "project-log-changed";
/// Sent to the UI with the project's path when its notes.md changed.
pub const NOTES_EVENT: &str = "project-notes-changed";
/// Saves come as a burst of changes; wait this long for quiet before telling the UI.
const SETTLE: Duration = Duration::from_millis(120);
/// How often the watched files are looked at.
const POLL: Duration = Duration::from_millis(500);
/// The files in `.horizon/` that matter, and the event each one sends.
const WATCHED: [(&str, &str); 4] =
    [("roadmap.md", CHANGED_EVENT), ("project.json", CHANGED_EVENT), ("log.jsonl", LOG_EVENT), ("notes.md", NOTES_EVENT)];

/// The running poller. Dropping the sender stops its thread at once.
#[derive(Default)]
pub struct ProjectWatcher(Mutex<Option<Sender<()>>>);

/// What a file looked like last time: its size and change time, or `None` when it's missing.
type Stamp = Option<(u64, Option<SystemTime>)>;

fn stamp(file: &Path) -> Stamp {
    let meta = std::fs::metadata(file).ok()?;
    Some((meta.len(), meta.modified().ok()))
}

/// One watched file: the project's path (as the UI gave it), the event to send, where it is, how it looked.
struct WatchedFile {
    project: String,
    event: &'static str,
    path: PathBuf,
    last: Stamp,
}

fn watched_files(projects: &[String]) -> Vec<WatchedFile> {
    projects
        .iter()
        .flat_map(|project| {
            WATCHED.iter().map(move |(name, event)| {
                let path = PathBuf::from(project).join(HORIZON_DIR).join(name);
                WatchedFile { project: project.clone(), event, last: stamp(&path), path }
            })
        })
        .collect()
}

/// Looks at the files every `POLL` and sends (project, event) for each one that changed, appeared or
/// went away, until the returned sender is dropped (or nobody listens to `tx` any more).
fn start_poller(projects: &[String], tx: Sender<(String, &'static str)>) -> Sender<()> {
    let mut files = watched_files(projects);
    let (stop, stopped) = channel::<()>();
    std::thread::spawn(move || {
        while let Err(RecvTimeoutError::Timeout) = stopped.recv_timeout(POLL) {
            for file in &mut files {
                let now = stamp(&file.path);
                if now != file.last {
                    file.last = now;
                    if tx.send((file.project.clone(), file.event)).is_err() {
                        return;
                    }
                }
            }
        }
    });
    stop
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

/// Watches these projects (replacing the previous list). A missing folder or file is fine: it's
/// reported when it appears, and a folder that's moved away is reported once (the UI then shows it
/// as missing until it's relinked).
#[tauri::command]
pub fn watch_projects(app: AppHandle, state: State<ProjectWatcher>, paths: Vec<String>) -> Result<(), String> {
    let stop = start_poller(&paths, start_emitter(app));
    // Replacing the old sender stops the old poller; its emitter thread ends with it.
    *state.0.lock().map_err(|_| "The file watcher is broken. Restart Horizon.".to_string())? = Some(stop);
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
#[tauri::command(async)]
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
    fn reports_changes_and_never_locks_the_project_folder() {
        let dir = std::env::temp_dir().join(format!("horizon-test-watch-poll-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let project = dir.join("proj");
        let horizon = project.join(HORIZON_DIR);
        fs::create_dir_all(&horizon).unwrap();
        // Each file appears whole, and each change has another size: a poll that lands in the middle of a plain write
        // sees two changes, and two writes within one tick of the clock look the same when their sizes match.
        let save = |name: &str, text: &str| crate::files::write_atomic(&horizon.join(name), text).unwrap();
        save("roadmap.md", "# A\n");
        let name = project.to_string_lossy().to_string();
        let (tx, rx) = channel();
        let _stop = start_poller(&[name.clone()], tx);
        let next = || rx.recv_timeout(Duration::from_secs(3)).expect("a change should be reported");

        save("roadmap.md", "# B, changed\n");
        assert_eq!(next(), (name.clone(), CHANGED_EVENT));
        save("project.json", "{}");
        assert_eq!(next(), (name.clone(), CHANGED_EVENT));
        save("log.jsonl", "{}\n");
        assert_eq!(next(), (name.clone(), LOG_EVENT));
        save("notes.md", "# Notes\n");
        assert_eq!(next(), (name.clone(), NOTES_EVENT));
        save("notes.txt", "not watched");
        assert!(rx.recv_timeout(POLL * 3).is_err());

        // The whole point: Windows lets the folder be renamed while it's watched.
        let moved = dir.join("proj-moved");
        fs::rename(&project, &moved).expect("the watched project folder should be renamable");
        let mut gone: Vec<_> = (0..4).map(|_| next()).collect();
        gone.sort();
        assert_eq!(gone, vec![(name.clone(), CHANGED_EVENT), (name.clone(), CHANGED_EVENT), (name.clone(), LOG_EVENT), (name.clone(), NOTES_EVENT)]);
        fs::remove_dir_all(dir).unwrap();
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
