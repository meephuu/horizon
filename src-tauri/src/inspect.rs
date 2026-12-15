// What the Add Project modal shows about a picked folder (docs/SPEC.md → Add Project modal, step 2): is it a git
// repo, which stack it looks like, and whether it has a TODO.md / ROADMAP.md to import. Read-only and quick: only the
// folder itself and its direct subfolders are looked at.

use serde::Serialize;
use std::fs;
use std::path::Path;

/// Files bigger than this aren't offered for import (a TODO list is never this big).
const MAX_IMPORT_BYTES: u64 = 1024 * 1024;

/// Subfolders never worth looking into for the stack.
const SKIP_DIRS: [&str; 8] = [".git", ".horizon", ".claude", "node_modules", "target", "dist", "build", ".venv"];

/// A file name that means a stack, matched case-insensitively against the folder's own files.
const MARKER_FILES: [(&str, &str); 18] = [
    ("package.json", "Node"),
    ("cargo.toml", "Rust"),
    ("pyproject.toml", "Python"),
    ("requirements.txt", "Python"),
    ("setup.py", "Python"),
    ("go.mod", "Go"),
    ("pom.xml", "Java"),
    ("build.gradle", "Java"),
    ("build.gradle.kts", "Kotlin"),
    ("gemfile", "Ruby"),
    ("composer.json", "PHP"),
    ("pubspec.yaml", "Flutter"),
    ("package.swift", "Swift"),
    ("cmakelists.txt", "C/C++"),
    ("project.godot", "Godot"),
    ("deno.json", "Deno"),
    ("mix.exs", "Elixir"),
    ("tauri.conf.json", "Tauri"),
];

/// A file extension that means a stack, looked for in the folder and its direct subfolders.
const MARKER_EXTS: [(&str, &str); 16] = [
    ("csproj", ".NET"),
    ("sln", ".NET"),
    ("tex", "LaTeX"),
    ("ipynb", "Jupyter"),
    ("blend", "Blender"),
    ("psd", "Photoshop"),
    ("kra", "Krita"),
    ("clip", "Clip Studio"),
    ("aseprite", "Aseprite"),
    ("afdesign", "Affinity"),
    ("afphoto", "Affinity"),
    ("procreate", "Procreate"),
    ("fig", "Figma"),
    ("als", "Ableton"),
    ("flp", "FL Studio"),
    ("unity", "Unity"),
];

/// Names of files that can be imported as a roadmap, in the order they're offered.
const IMPORT_NAMES: [&str; 2] = ["todo.md", "roadmap.md"];

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ImportFile {
    /// The file's name as it is on disk, e.g. "TODO.md".
    name: String,
    text: String,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FolderInfo {
    exists: bool,
    /// `.horizon/project.json` is already there: the folder is just added.
    has_horizon: bool,
    is_git: bool,
    /// Stack names, each once, in the order found (marker files first).
    stack: Vec<String>,
    /// TODO.md / ROADMAP.md in the folder itself, with their text.
    import_files: Vec<ImportFile>,
}

fn push_once(stack: &mut Vec<String>, name: &str) {
    if !stack.iter().any(|s| s == name) {
        stack.push(name.to_string());
    }
}

fn ext_stack(file_name: &str) -> Option<&'static str> {
    let ext = Path::new(file_name).extension()?.to_str()?.to_ascii_lowercase();
    MARKER_EXTS.iter().find(|(e, _)| *e == ext).map(|(_, s)| *s)
}

pub fn inspect(folder: &Path) -> FolderInfo {
    let mut info = FolderInfo { exists: folder.is_dir(), has_horizon: false, is_git: false, stack: vec![], import_files: vec![] };
    if !info.exists {
        return info;
    }
    info.has_horizon = folder.join(".horizon").join("project.json").is_file();
    // `.git` is a folder in a normal repo and a file in a worktree or submodule.
    info.is_git = folder.join(".git").exists();

    let Ok(entries) = fs::read_dir(folder) else { return info };
    let mut files: Vec<(String, u64)> = vec![];
    let mut dirs: Vec<String> = vec![];
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        match entry.metadata() {
            Ok(m) if m.is_file() => files.push((name, m.len())),
            Ok(m) if m.is_dir() => dirs.push(name),
            _ => {}
        }
    }
    files.sort();
    dirs.sort();

    let mut from_exts: Vec<&str> = vec![];
    for (name, _) in &files {
        let lower = name.to_ascii_lowercase();
        if let Some((_, s)) = MARKER_FILES.iter().find(|(f, _)| *f == lower) {
            push_once(&mut info.stack, s);
        }
        if let Some(s) = ext_stack(name) {
            from_exts.push(s);
        }
    }
    // One level down, so a thesis in `chapters/` or art in `scenes/` still counts. Capped so a huge folder stays quick.
    let mut looked = 0;
    'dirs: for dir in dirs.iter().filter(|d| !SKIP_DIRS.contains(&d.to_ascii_lowercase().as_str())) {
        let Ok(entries) = fs::read_dir(folder.join(dir)) else { continue };
        for entry in entries.flatten() {
            looked += 1;
            if looked > 2000 {
                break 'dirs;
            }
            if let Some(s) = ext_stack(&entry.file_name().to_string_lossy()) {
                from_exts.push(s);
            }
        }
    }
    for s in from_exts {
        push_once(&mut info.stack, s);
    }

    for wanted in IMPORT_NAMES {
        let Some((name, len)) = files.iter().find(|(n, _)| n.to_ascii_lowercase() == wanted) else { continue };
        if *len > MAX_IMPORT_BYTES {
            continue;
        }
        if let Ok(text) = fs::read_to_string(folder.join(name)) {
            info.import_files.push(ImportFile { name: name.clone(), text });
        }
    }
    info
}

/// What the Add Project modal needs to know about a picked folder. Never fails: a folder that can't be read just has
/// nothing detected.
#[tauri::command(async)]
pub fn inspect_folder(path: String) -> FolderInfo {
    inspect(Path::new(&path))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("horizon-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn finds_git_stack_and_todo_files() {
        let dir = temp_dir("inspect");
        fs::create_dir_all(dir.join(".git")).unwrap();
        fs::write(dir.join("package.json"), "{}").unwrap();
        fs::write(dir.join("Cargo.toml"), "").unwrap();
        fs::write(dir.join("TODO.md"), "- [ ] a").unwrap();
        fs::write(dir.join("Roadmap.md"), "## v1").unwrap();
        fs::create_dir_all(dir.join("art")).unwrap();
        fs::write(dir.join("art").join("cover.KRA"), "").unwrap();
        fs::create_dir_all(dir.join("node_modules").join("x")).unwrap();
        fs::write(dir.join("node_modules").join("thing.tex"), "").unwrap();

        let info = inspect(&dir);
        assert!(info.exists && info.is_git && !info.has_horizon);
        assert_eq!(info.stack, vec!["Rust", "Node", "Krita"]);
        let names: Vec<_> = info.import_files.iter().map(|f| f.name.as_str()).collect();
        assert_eq!(names, vec!["TODO.md", "Roadmap.md"]);
        assert_eq!(info.import_files[0].text, "- [ ] a");

        fs::create_dir_all(dir.join(".horizon")).unwrap();
        fs::write(dir.join(".horizon").join("project.json"), "{}").unwrap();
        assert!(inspect(&dir).has_horizon);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_missing_folder_has_nothing() {
        let info = inspect(Path::new("Z:/surely/not/here/horizon"));
        assert!(!info.exists && !info.is_git && info.stack.is_empty() && info.import_files.is_empty());
    }
}
