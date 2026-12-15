// Read-only git for the Activity tab and the Overview's Git card: recent commits on the current branch, and
// the branch's status (ahead / behind, changed files).
// Projects can be any folder, so "not a git repo" and "git isn't installed" are normal answers, not errors.
// Only read commands run (`rev-parse`, `log`, `rev-list`, `status`), with optional locks off, so Horizon never
// changes a repo.
// All commands are async (off the main thread): git can take seconds in a big repo, and a command on the main
// thread freezes the whole window until it ends (found 2026-12-15: 4.6 s per `git log --shortstat` in a repo
// with 1 GiB of history, on every Overview / Activity open, every 30 s and on every window focus).

use serde::Serialize;
use std::collections::HashMap;
use std::io::Write;
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::{Mutex, OnceLock};

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Commit {
    pub hash: String,
    pub short: String,
    /// Commit time, ms since 1970.
    pub time: i64,
    pub author: String,
    pub subject: String,
    pub files: u32,
    pub added: u32,
    pub removed: u32,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct GitLog {
    /// False for folders that aren't in a git repo, or when git isn't installed.
    pub is_repo: bool,
    /// The current branch, or None when HEAD is detached or the repo has no commits yet.
    pub branch: Option<String>,
    /// Newest first.
    pub commits: Vec<Commit>,
    /// With `since_ms`: whether the branch has commits before it. Without: whether there are more than `max`.
    pub has_older: bool,
}

fn git_command(dir: &Path, args: &[&str]) -> Command {
    let mut cmd = Command::new("git");
    cmd.arg("-C").arg(dir).args(args).env("GIT_OPTIONAL_LOCKS", "0");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

/// Runs a read-only git command in `dir`. None when git is missing or the command fails.
fn git(dir: &Path, args: &[&str]) -> Option<String> {
    let out = git_command(dir, args).output().ok()?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).into_owned())
}

/// Same, with `input` on stdin (for long lists of commits, which don't fit on a Windows command line).
fn git_with_input(dir: &Path, args: &[&str], input: &str) -> Option<String> {
    let mut child = git_command(dir, args).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().ok()?;
    let mut stdin = child.stdin.take()?;
    let input = input.to_string();
    // Write from another thread so a full stdout pipe can't block the write.
    let writer = std::thread::spawn(move || stdin.write_all(input.as_bytes()));
    let out = child.wait_with_output().ok()?;
    let _ = writer.join();
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).into_owned())
}

/// Files changed, lines added, lines removed, per commit hash. A commit never changes, so each one is
/// counted once per run (counting is the slow part of `git log`).
fn stats_cache() -> &'static Mutex<HashMap<String, (u32, u32, u32)>> {
    static CACHE: OnceLock<Mutex<HashMap<String, (u32, u32, u32)>>> = OnceLock::new();
    CACHE.get_or_init(Default::default)
}

/// Fills in the stats of `commits`, counting only those not counted before.
fn add_stats(dir: &Path, commits: &mut [Commit]) {
    let missing: Vec<&str> = {
        let cache = stats_cache().lock().unwrap_or_else(|e| e.into_inner());
        commits.iter().filter(|c| !cache.contains_key(&c.hash)).map(|c| c.hash.as_str()).collect()
    };
    if !missing.is_empty() {
        let format = format!("--format={MARK}%H{SEP}%h{SEP}%ct{SEP}%an{SEP}%s");
        let input = missing.join("\n") + "\n";
        if let Some(text) = git_with_input(dir, &["log", "--no-color", "--no-walk=unsorted", "--stdin", "--shortstat", &format], &input) {
            let mut cache = stats_cache().lock().unwrap_or_else(|e| e.into_inner());
            for c in parse_log(&text) {
                cache.insert(c.hash, (c.files, c.added, c.removed));
            }
        }
    }
    let cache = stats_cache().lock().unwrap_or_else(|e| e.into_inner());
    for c in commits.iter_mut() {
        if let Some(&(files, added, removed)) = cache.get(&c.hash) {
            (c.files, c.added, c.removed) = (files, added, removed);
        }
    }
}

/// Field separator in the log format (a control character no commit subject contains).
const SEP: char = '\u{1f}';
/// Starts each commit's header line, so the `--shortstat` lines in between can be told apart.
const MARK: &str = "\u{1e}";

/// Parses `git log --format=<MARK>%H<SEP>%h<SEP>%ct<SEP>%an<SEP>%s --shortstat`.
fn parse_log(text: &str) -> Vec<Commit> {
    let mut commits: Vec<Commit> = Vec::new();
    for line in text.lines() {
        if let Some(header) = line.strip_prefix(MARK) {
            let f: Vec<&str> = header.splitn(5, SEP).collect();
            if f.len() < 5 {
                continue;
            }
            commits.push(Commit {
                hash: f[0].to_string(),
                short: f[1].to_string(),
                time: f[2].parse::<i64>().unwrap_or(0) * 1000,
                author: f[3].to_string(),
                subject: f[4].to_string(),
                files: 0,
                added: 0,
                removed: 0,
            });
        } else if let Some(c) = commits.last_mut() {
            // " 3 files changed, 12 insertions(+), 4 deletions(-)"
            for part in line.split(',') {
                let mut words = part.split_whitespace();
                let (Some(n), Some(what)) = (words.next().and_then(|n| n.parse::<u32>().ok()), words.next()) else { continue };
                if what.starts_with("file") {
                    c.files = n;
                } else if what.starts_with("insertion") {
                    c.added = n;
                } else if what.starts_with("deletion") {
                    c.removed = n;
                }
            }
        }
    }
    commits
}

/// Commits on the current branch since `since_ms` (all when None), newest first, at most `max`.
/// `stats` adds files changed and lines added / removed (slow in big repos the first time; cached after).
#[tauri::command(async)]
pub fn git_log(path: String, since_ms: Option<i64>, max: u32, stats: Option<bool>) -> GitLog {
    let dir = Path::new(&path);
    let not_repo = GitLog { is_repo: false, branch: None, commits: Vec::new(), has_older: false };
    let Some(inside) = git(dir, &["rev-parse", "--is-inside-work-tree"]) else { return not_repo };
    if inside.trim() != "true" {
        return not_repo;
    }
    let branch = git(dir, &["symbolic-ref", "--quiet", "--short", "HEAD"]).map(|b| b.trim().to_string()).filter(|b| !b.is_empty());
    let format = format!("--format={MARK}%H{SEP}%h{SEP}%ct{SEP}%an{SEP}%s");
    let max = max.clamp(1, 1000);
    let max_arg = format!("--max-count={max}");
    let mut args = vec!["log", "--no-color", format.as_str(), max_arg.as_str()];
    let since = since_ms.map(|ms| format!("--since=@{}", ms / 1000));
    if let Some(s) = &since {
        args.push(s.as_str());
    }
    // A repo without commits makes `git log` fail: that's just an empty list.
    let mut commits = git(dir, &args).map(|t| parse_log(&t)).unwrap_or_default();
    if stats == Some(true) {
        add_stats(dir, &mut commits);
    }
    // One cheap look for a commit past the list (no stats).
    let older = match since_ms {
        Some(ms) => git(dir, &["rev-list", "--max-count=1", &format!("--before=@{}", ms / 1000), "HEAD"]),
        None if commits.len() as u32 == max => git(dir, &["rev-list", "--max-count=1", &format!("--skip={max}"), "HEAD"]),
        None => None,
    };
    let has_older = older.is_some_and(|t| !t.trim().is_empty());
    GitLog { is_repo: true, branch, commits, has_older }
}

/// Whether git ignores `file` (a path inside the project, e.g. `.horizon/log.jsonl`). None when the folder
/// isn't in a repo. A file git already tracks counts as not ignored, since it does end up in commits.
#[tauri::command(async)]
pub fn git_ignores(path: String, file: String) -> Option<bool> {
    let dir = Path::new(&path);
    if git(dir, &["rev-parse", "--is-inside-work-tree"])?.trim() != "true" {
        return None;
    }
    // `check-ignore -q` exits 0 when the file is ignored, 1 when it isn't.
    Some(git(dir, &["check-ignore", "-q", file.as_str()]).is_some())
}

#[derive(Serialize, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct GitStatus {
    pub is_repo: bool,
    /// None when HEAD is detached.
    pub branch: Option<String>,
    /// The branch it tracks, e.g. `origin/main`, if any.
    pub upstream: Option<String>,
    /// Commits not pushed / not pulled yet (0 without an upstream).
    pub ahead: u32,
    pub behind: u32,
    /// Changed, staged, untracked and conflicted files.
    pub changes: u32,
}

/// Parses `git status --porcelain=v2 --branch`.
fn parse_status(text: &str) -> GitStatus {
    let mut st = GitStatus { is_repo: true, ..GitStatus::default() };
    for line in text.lines() {
        if let Some(head) = line.strip_prefix("# branch.head ") {
            st.branch = (head != "(detached)").then(|| head.to_string());
        } else if let Some(up) = line.strip_prefix("# branch.upstream ") {
            st.upstream = Some(up.to_string());
        } else if let Some(ab) = line.strip_prefix("# branch.ab ") {
            for part in ab.split_whitespace() {
                if let Some(n) = part.strip_prefix('+') {
                    st.ahead = n.parse().unwrap_or(0);
                } else if let Some(n) = part.strip_prefix('-') {
                    st.behind = n.parse().unwrap_or(0);
                }
            }
        } else if !line.starts_with('#') && !line.trim().is_empty() {
            st.changes += 1;
        }
    }
    st
}

/// Branch, ahead / behind its upstream, and how many files have changes. Read-only (no fetch).
#[tauri::command(async)]
pub fn git_status(path: String) -> GitStatus {
    let dir = Path::new(&path);
    match git(dir, &["rev-parse", "--is-inside-work-tree"]) {
        Some(inside) if inside.trim() == "true" => {}
        _ => return GitStatus::default(),
    }
    git(dir, &["status", "--porcelain=v2", "--branch", "--untracked-files=normal"])
        .map(|t| parse_status(&t))
        .unwrap_or(GitStatus { is_repo: true, ..GitStatus::default() })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_commits_and_their_stats() {
        let text = format!(
            "{MARK}abc123{SEP}abc{SEP}1796572179{SEP}Phu{SEP}Fix: a, b and c\n\n 3 files changed, 12 insertions(+), 4 deletions(-)\n\
             {MARK}def456{SEP}def{SEP}1796500000{SEP}Phu{SEP}Only deletions\n\n 1 file changed, 2 deletions(-)\n\
             {MARK}0a0b0c{SEP}0a0{SEP}1796400000{SEP}Phu{SEP}Empty merge\n"
        );
        let commits = parse_log(&text);
        assert_eq!(commits.len(), 3);
        assert_eq!((commits[0].subject.as_str(), commits[0].time), ("Fix: a, b and c", 1_796_572_179_000));
        assert_eq!((commits[0].files, commits[0].added, commits[0].removed), (3, 12, 4));
        assert_eq!((commits[1].files, commits[1].added, commits[1].removed), (1, 0, 2));
        assert_eq!((commits[2].files, commits[2].added), (0, 0));
    }

    #[test]
    fn parses_status() {
        let text = "# branch.oid abc
# branch.head main
# branch.upstream origin/main
# branch.ab +2 -1
                    1 .M N... 100644 100644 100644 a b src/App.tsx
? notes.md
";
        let st = parse_status(text);
        assert_eq!(
            st,
            GitStatus { is_repo: true, branch: Some("main".into()), upstream: Some("origin/main".into()), ahead: 2, behind: 1, changes: 2 }
        );
        let detached = parse_status("# branch.oid abc
# branch.head (detached)
");
        assert_eq!((detached.branch, detached.upstream, detached.changes), (None, None, 0));
    }

    #[test]
    fn a_plain_folder_is_not_a_repo() {
        let dir = std::env::temp_dir().join(format!("horizon-test-git-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        // The temp folder isn't inside a repo (and if git is missing, the answer is the same).
        let log = git_log(dir.to_string_lossy().to_string(), None, 10, Some(true));
        assert!(!log.is_repo && log.commits.is_empty());
        assert!(!git_status(dir.to_string_lossy().to_string()).is_repo);
        assert_eq!(git_ignores(dir.to_string_lossy().to_string(), ".horizon/log.jsonl".into()), None);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn tells_whether_a_file_is_ignored() {
        if git(Path::new("."), &["--version"]).is_none() {
            return;
        }
        let root = env!("CARGO_MANIFEST_DIR").to_string();
        // src-tauri/.gitignore lists target/; Cargo.toml is tracked.
        assert_eq!(git_ignores(root.clone(), "target/x".into()), Some(true));
        assert_eq!(git_ignores(root, "Cargo.toml".into()), Some(false));
    }

    #[test]
    fn reads_this_repo() {
        // Horizon's own repo: skipped when git isn't on PATH.
        if git(Path::new("."), &["--version"]).is_none() {
            return;
        }
        let root = env!("CARGO_MANIFEST_DIR").to_string();
        let log = git_log(root.clone(), None, 2, Some(true));
        assert!(log.is_repo);
        assert!(!log.commits.is_empty() && log.commits.len() <= 2);
        assert!(log.commits[0].time > 0 && !log.commits[0].short.is_empty());
        // This repo has more than 2 commits, and more than 0 before the newest one's time.
        assert!(log.has_older);
        assert!(git_log(root.clone(), Some(log.commits[1].time - 1000), 50, Some(false)).has_older);
        // Stats come from the cache the second time, and match what one `git log --shortstat` says.
        let direct = parse_log(&git(Path::new(&root), &["log", "--no-color", "--shortstat", &format!("--format={MARK}%H{SEP}%h{SEP}%ct{SEP}%an{SEP}%s"), "--max-count=2"]).unwrap());
        assert_eq!(git_log(root.clone(), None, 2, Some(true)).commits, direct);
        // Without stats the numbers stay 0.
        assert!(git_log(root, None, 2, Some(false)).commits.iter().all(|c| c.files == 0 && c.added == 0));
    }
}
