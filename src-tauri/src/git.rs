// Read-only git for the Activity tab and the Overview's Git card: recent commits on the current branch, and
// the branch's status (ahead / behind, changed files).
// Projects can be any folder, so "not a git repo" and "git isn't installed" are normal answers, not errors.
// Only read commands run (`rev-parse`, `log`, `status`), with optional locks off, so Horizon never changes a repo.

use serde::Serialize;
use std::path::Path;
use std::process::Command;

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
}

/// Runs a read-only git command in `dir`. None when git is missing or the command fails.
fn git(dir: &Path, args: &[&str]) -> Option<String> {
    let mut cmd = Command::new("git");
    cmd.arg("-C").arg(dir).args(args).env("GIT_OPTIONAL_LOCKS", "0");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let out = cmd.output().ok()?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).into_owned())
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
#[tauri::command]
pub fn git_log(path: String, since_ms: Option<i64>, max: u32) -> GitLog {
    let dir = Path::new(&path);
    let not_repo = GitLog { is_repo: false, branch: None, commits: Vec::new() };
    let Some(inside) = git(dir, &["rev-parse", "--is-inside-work-tree"]) else { return not_repo };
    if inside.trim() != "true" {
        return not_repo;
    }
    let branch = git(dir, &["symbolic-ref", "--quiet", "--short", "HEAD"]).map(|b| b.trim().to_string()).filter(|b| !b.is_empty());
    let format = format!("--format={MARK}%H{SEP}%h{SEP}%ct{SEP}%an{SEP}%s");
    let max = format!("--max-count={}", max.clamp(1, 1000));
    let mut args = vec!["log", "--no-color", "--shortstat", format.as_str(), max.as_str()];
    let since = since_ms.map(|ms| format!("--since=@{}", ms / 1000));
    if let Some(s) = &since {
        args.push(s.as_str());
    }
    // A repo without commits makes `git log` fail: that's just an empty list.
    let commits = git(dir, &args).map(|t| parse_log(&t)).unwrap_or_default();
    GitLog { is_repo: true, branch, commits }
}

/// Whether git ignores `file` (a path inside the project, e.g. `.horizon/log.jsonl`). None when the folder
/// isn't in a repo. A file git already tracks counts as not ignored, since it does end up in commits.
#[tauri::command]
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
#[tauri::command]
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
        let log = git_log(dir.to_string_lossy().to_string(), None, 10);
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
        let log = git_log(env!("CARGO_MANIFEST_DIR").to_string(), None, 2);
        assert!(log.is_repo);
        assert!(!log.commits.is_empty() && log.commits.len() <= 2);
        assert!(log.commits[0].time > 0 && !log.commits[0].short.is_empty());
    }
}
