// File access for the UI: the global config and each project's `.horizon/` folder.
// The UI does all parsing (roadmap.md, JSON); Rust only reads and writes text, so a broken file
// can be shown with its error instead of failing here.

use serde::Serialize;
use std::fs::{self, File, OpenOptions};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use tauri::{AppHandle, Manager};

const HORIZON_DIR: &str = ".horizon";
const PROJECT_FILE: &str = "project.json";
const ROADMAP_FILE: &str = "roadmap.md";
const NOTES_FILE: &str = "notes.md";

fn err(context: &str, e: std::io::Error) -> String {
    format!("{context}: {e}")
}

/// `%APPDATA%/Horizon/config.json`. For testing, `HORIZON_CONFIG_DIR` points to another folder
/// (so trying things out never touches your real project list).
fn config_path(app: &AppHandle) -> Result<PathBuf, String> {
    if let Some(dir) = std::env::var_os("HORIZON_CONFIG_DIR").filter(|d| !d.is_empty()) {
        return Ok(PathBuf::from(dir).join("config.json"));
    }
    let base = app.path().config_dir().map_err(|e| format!("Can't find the app data folder: {e}"))?;
    Ok(base.join("Horizon").join("config.json"))
}

/// Milliseconds since 1970 when the file was last changed.
fn modified_ms(path: &Path) -> Option<u64> {
    let time = fs::metadata(path).ok()?.modified().ok()?;
    Some(time.duration_since(UNIX_EPOCH).ok()?.as_millis() as u64)
}

/// `Ok(None)` when the file doesn't exist.
fn read_optional(path: &Path) -> Result<Option<String>, String> {
    match fs::read_to_string(path) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(err(&format!("Can't read {}", path.display()), e)),
    }
}

/// Writes the whole file to a temp file next to it, then renames it over the old one, so a crash
/// or a full disk never leaves a half-written file behind.
pub(crate) fn write_atomic(path: &Path, text: &str) -> Result<(), String> {
    let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("file");
    let tmp = path.with_file_name(format!(".{name}.horizon-tmp"));
    let result = (|| {
        let mut file = File::create(&tmp)?;
        file.write_all(text.as_bytes())?;
        file.sync_all()?;
        drop(file);
        fs::rename(&tmp, path)
    })();
    result.map_err(|e| {
        let _ = fs::remove_file(&tmp);
        err(&format!("Can't save {}", path.display()), e)
    })
}

// ── Global config ──────────────────────────────────────────────────────────

/// The config file's text, or `None` on first launch.
#[tauri::command]
pub fn read_config(app: AppHandle) -> Result<Option<String>, String> {
    read_optional(&config_path(&app)?)
}

#[tauri::command]
pub fn write_config(app: AppHandle, text: String) -> Result<(), String> {
    let path = config_path(&app)?;
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| err("Can't create the app data folder", e))?;
    }
    write_atomic(&path, &text)
}

// ── Projects ───────────────────────────────────────────────────────────────

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectFiles {
    folder_exists: bool,
    project_json: Option<String>,
    roadmap: Option<String>,
    /// When roadmap.md was last saved (ms since 1970).
    roadmap_modified: Option<u64>,
}

#[tauri::command(async)]
pub fn read_project(path: String) -> Result<ProjectFiles, String> {
    let folder = PathBuf::from(&path);
    if !folder.is_dir() {
        return Ok(ProjectFiles { folder_exists: false, project_json: None, roadmap: None, roadmap_modified: None });
    }
    let dir = folder.join(HORIZON_DIR);
    let roadmap_path = dir.join(ROADMAP_FILE);
    Ok(ProjectFiles {
        folder_exists: true,
        project_json: read_optional(&dir.join(PROJECT_FILE))?,
        roadmap: read_optional(&roadmap_path)?,
        roadmap_modified: modified_ms(&roadmap_path),
    })
}

/// What `write_roadmap` did.
#[derive(Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum WriteOutcome {
    /// The file was saved. `modified` is its new change time.
    Saved { modified: Option<u64> },
    /// The file on disk no longer matches `expected` (you or Claude edited it), so nothing was
    /// written. `files` is what's on disk now, so the UI can reload it.
    Changed { files: ProjectFiles },
}

/// Saves roadmap.md, but only if the file on disk still has the text Horizon last read
/// (`expected`). Reading and writing happen in one command, so the gap where another edit could
/// slip in is as small as it can be.
#[tauri::command]
pub fn write_roadmap(path: String, text: String, expected: String) -> Result<WriteOutcome, String> {
    let file = PathBuf::from(&path).join(HORIZON_DIR).join(ROADMAP_FILE);
    if read_optional(&file)?.as_deref() != Some(expected.as_str()) {
        return Ok(WriteOutcome::Changed { files: read_project(path)? });
    }
    write_atomic(&file, &text)?;
    Ok(WriteOutcome::Saved { modified: modified_ms(&file) })
}

/// Saves project.json, but only if it still has the text Horizon just read (`expected`).
#[tauri::command]
pub fn write_project_json(path: String, text: String, expected: String) -> Result<(), String> {
    let file = PathBuf::from(&path).join(HORIZON_DIR).join(PROJECT_FILE);
    if read_optional(&file)?.as_deref() != Some(expected.as_str()) {
        return Err("project.json changed while Horizon was updating it. Try again.".into());
    }
    write_atomic(&file, &text)
}

/// `.horizon/notes.md`, or `None` when there isn't one.
#[tauri::command(async)]
pub fn read_notes(path: String) -> Result<Option<String>, String> {
    read_optional(&PathBuf::from(&path).join(HORIZON_DIR).join(NOTES_FILE))
}

/// Saves notes.md, but only if it still has the text Horizon just read (`expected`; `None`: no file yet).
#[tauri::command]
pub fn write_notes(path: String, text: String, expected: Option<String>) -> Result<(), String> {
    let dir = PathBuf::from(&path).join(HORIZON_DIR);
    if !dir.is_dir() {
        return Err(format!("{path} has no .horizon folder."));
    }
    let file = dir.join(NOTES_FILE);
    if read_optional(&file)? != expected {
        return Err("notes.md changed while Horizon was saving it. Try again.".into());
    }
    write_atomic(&file, &text)
}

/// Creates `.horizon/` with project.json and roadmap.md. A file that already exists is left as it is.
#[tauri::command]
pub fn create_project(path: String, project_json: String, roadmap: String) -> Result<(), String> {
    let folder = PathBuf::from(&path);
    if !folder.is_dir() {
        return Err(format!("The folder {path} doesn't exist."));
    }
    let dir = folder.join(HORIZON_DIR);
    fs::create_dir_all(&dir).map_err(|e| err("Can't create the .horizon folder", e))?;
    for (name, text) in [(PROJECT_FILE, &project_json), (ROADMAP_FILE, &roadmap)] {
        let file = dir.join(name);
        match OpenOptions::new().write(true).create_new(true).open(&file) {
            Ok(mut f) => f.write_all(text.as_bytes()).map_err(|e| err(&format!("Can't write {name}"), e))?,
            Err(e) if e.kind() == ErrorKind::AlreadyExists => {}
            Err(e) => return Err(err(&format!("Can't create {name}"), e)),
        }
    }
    Ok(())
}

// ── Project Settings ───────────────────────────────────────────────────────

/// The files Horizon keeps in `.horizon/`, in the order Settings lists them.
pub(crate) const HORIZON_FILES: [&str; 4] = [PROJECT_FILE, ROADMAP_FILE, NOTES_FILE, "log.jsonl"];

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HorizonFile {
    name: String,
    /// None when the file doesn't exist.
    bytes: Option<u64>,
}

/// Horizon's files in the project and their sizes.
#[tauri::command(async)]
pub fn horizon_files(path: String) -> Vec<HorizonFile> {
    let dir = PathBuf::from(&path).join(HORIZON_DIR);
    HORIZON_FILES
        .iter()
        .map(|name| HorizonFile { name: (*name).to_string(), bytes: fs::metadata(dir.join(name)).ok().filter(|m| m.is_file()).map(|m| m.len()) })
        .collect()
}

/// Opens the project folder in File Explorer.
#[tauri::command(async)]
pub fn show_folder(path: String) -> Result<(), String> {
    let folder = PathBuf::from(path.replace('/', std::path::MAIN_SEPARATOR_STR));
    if !folder.is_dir() {
        return Err(format!("The folder {path} doesn't exist."));
    }
    tauri_plugin_opener::open_path(&folder, None::<&str>).map_err(|e| format!("Couldn't open the folder: {e}"))
}

/// "Delete Horizon data": moves the project's `.horizon/` folder to the Recycle Bin, so it can be put back.
/// (The UI takes the CLAUDE.md block and the hooks out first.)
#[tauri::command(async)]
pub fn trash_horizon_data(path: String) -> Result<(), String> {
    let dir = PathBuf::from(path.replace('/', std::path::MAIN_SEPARATOR_STR)).join(HORIZON_DIR);
    if !dir.is_dir() {
        return Ok(());
    }
    trash::delete(&dir).map_err(|e| format!("Couldn't move .horizon to the Recycle Bin: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("horizon-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn creates_a_project_without_overwriting() {
        let dir = temp_dir("create");
        let path = dir.to_string_lossy().to_string();
        fs::create_dir_all(dir.join(HORIZON_DIR)).unwrap();
        fs::write(dir.join(HORIZON_DIR).join(ROADMAP_FILE), "mine").unwrap();

        create_project(path.clone(), "{}".into(), "new".into()).unwrap();
        let files = read_project(path).unwrap();
        assert!(files.folder_exists);
        assert_eq!(files.project_json.as_deref(), Some("{}"));
        assert_eq!(files.roadmap.as_deref(), Some("mine"));
        assert!(files.roadmap_modified.is_some());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn writes_the_roadmap_in_place() {
        let dir = temp_dir("write");
        let path = dir.to_string_lossy().to_string();
        create_project(path.clone(), "{}".into(), "old".into()).unwrap();
        let outcome = write_roadmap(path.clone(), "new
".into(), "old".into()).unwrap();
        assert!(matches!(outcome, WriteOutcome::Saved { modified: Some(_) }));
        assert_eq!(read_project(path).unwrap().roadmap.as_deref(), Some("new
"));
        let leftovers: Vec<_> = fs::read_dir(dir.join(HORIZON_DIR)).unwrap().collect();
        assert_eq!(leftovers.len(), 2, "no temp file left behind");
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn does_not_overwrite_a_roadmap_changed_on_disk() {
        let dir = temp_dir("changed");
        let path = dir.to_string_lossy().to_string();
        create_project(path.clone(), "{}".into(), "edited by Claude".into()).unwrap();
        match write_roadmap(path.clone(), "mine".into(), "what Horizon read".into()).unwrap() {
            WriteOutcome::Changed { files } => assert_eq!(files.roadmap.as_deref(), Some("edited by Claude")),
            WriteOutcome::Saved { .. } => panic!("should not have written"),
        }
        assert_eq!(read_project(path).unwrap().roadmap.as_deref(), Some("edited by Claude"));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn lists_horizon_files_with_sizes() {
        let dir = temp_dir("sizes");
        let path = dir.to_string_lossy().to_string();
        create_project(path.clone(), "{}".into(), "12345".into()).unwrap();
        let files = horizon_files(path);
        let got: Vec<_> = files.iter().map(|f| (f.name.as_str(), f.bytes)).collect();
        assert_eq!(got, vec![("project.json", Some(2)), ("roadmap.md", Some(5)), ("notes.md", None), ("log.jsonl", None)]);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn saves_notes_only_over_what_was_read() {
        let dir = temp_dir("notes");
        let path = dir.to_string_lossy().to_string();
        assert!(write_notes(path.clone(), "a".into(), None).is_err(), "no .horizon folder");
        create_project(path.clone(), "{}".into(), "r".into()).unwrap();
        assert_eq!(read_notes(path.clone()).unwrap(), None);
        write_notes(path.clone(), "a".into(), None).unwrap();
        assert!(write_notes(path.clone(), "b".into(), None).is_err());
        assert!(write_notes(path.clone(), "b".into(), Some("old".into())).is_err());
        write_notes(path.clone(), "b".into(), Some("a".into())).unwrap();
        assert_eq!(read_notes(path).unwrap().as_deref(), Some("b"));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn reports_a_missing_folder() {
        let files = read_project("Z:/does/not/exist/horizon".into()).unwrap();
        assert!(!files.folder_exists);
    }
}
