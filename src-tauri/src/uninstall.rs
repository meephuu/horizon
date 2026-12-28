// `horizon.exe uninstall`: run by the uninstaller just before it deletes horizon.exe (installer-hooks.nsh; not during
// an update). Takes Horizon's hooks out of every listed project's `.claude/settings.local.json`: they'd run a
// horizon.exe that's gone, and Claude Code would report an error at every session and edit.
// Everything else stays: `.horizon/`, CLAUDE.md, the user's own hooks and settings. If Horizon is installed again, it
// puts the hooks back when it starts (fixHookPaths in src/store/claude.ts), because project.json still says they're on.
// Like the hook, it never shows an error: a file it can't read safely is left as it was.

use serde_json::{Map, Value};
use std::path::{Path, PathBuf};

/// Entry point for `horizon.exe uninstall`. Never returns.
pub fn main() -> ! {
    if let (Some(config), Ok(exe)) = (config_file(), std::env::current_exe()) {
        clean(&config, &exe);
    }
    std::process::exit(0)
}

/// The same file as `config_path` in files.rs, without a running app to ask.
fn config_file() -> Option<PathBuf> {
    let set = |var: &str| std::env::var_os(var).filter(|v| !v.is_empty()).map(PathBuf::from);
    let dir = set("HORIZON_CONFIG_DIR").or_else(|| set("APPDATA").map(|d| d.join("Horizon")))?;
    Some(dir.join("config.json"))
}

/// Cleans every project in config.json.
fn clean(config: &Path, exe: &Path) {
    let Some(config) = std::fs::read_to_string(config).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()) else {
        return;
    };
    for path in config["projects"].as_array().into_iter().flatten().filter_map(|p| p["path"].as_str()) {
        let Ok(Some(text)) = crate::claude::read_claude_settings(path.to_string()) else { continue };
        if let Some(next) = without_hooks(&text, |hook| is_gone(hook, exe)) {
            let _ = crate::claude::write_claude_settings(path.to_string(), next, Some(text));
        }
    }
}

/// The program a Horizon hook runs, or `None` when Horizon didn't write the command (isHorizonCommand in claudeHooks.ts).
fn hook_exe(command: &str) -> Option<PathBuf> {
    let program = command.trim().strip_suffix("hook")?;
    if !program.ends_with(char::is_whitespace) {
        return None;
    }
    let program = program.trim().trim_matches('"').replace('\\', "/");
    let name = program.rsplit('/').next()?.to_ascii_lowercase();
    matches!(name.as_str(), "horizon.exe" | "horizon").then(|| PathBuf::from(program))
}

/// Whether a hook's program is the one being uninstalled, or already gone. Another Horizon that's still there
/// (a dev build) keeps its hooks.
fn is_gone(program: &Path, exe: &Path) -> bool {
    let plain = |p: &Path| p.to_string_lossy().replace('\\', "/").trim_start_matches("//?/").to_lowercase();
    plain(program) == plain(exe) || !program.is_file()
}

/// settings.local.json without Horizon's hooks that `gone` picks. `Some(None)`: nothing else was in it, so the file
/// can go. `None`: nothing to change, or not a file that can be edited safely.
fn without_hooks(text: &str, gone: impl Fn(&Path) -> bool) -> Option<Option<String>> {
    let mut settings: Map<String, Value> = serde_json::from_str(text).ok()?;
    let hooks = settings.get_mut("hooks")?.as_object_mut()?;
    let ours = |hook: &Value| hook["command"].as_str().and_then(hook_exe).is_some_and(|exe| gone(&exe));
    let mut changed = false;
    hooks.retain(|_, groups| {
        let Some(groups) = groups.as_array_mut() else { return true };
        let mut touched = false;
        groups.retain_mut(|group| {
            let Some(list) = group.get_mut("hooks").and_then(Value::as_array_mut) else { return true };
            let before = list.len();
            list.retain(|hook| !ours(hook));
            let removed = list.len() < before;
            touched |= removed;
            // A group or event that was already empty is the user's own.
            !(removed && list.is_empty())
        });
        changed |= touched;
        !(touched && groups.is_empty())
    });
    if !changed {
        return None;
    }
    if hooks.is_empty() {
        settings.shift_remove("hooks");
    }
    if settings.is_empty() {
        return Some(None);
    }
    let eol = if text.contains("\r\n") { "\r\n" } else { "\n" };
    Some(Some(serde_json::to_string_pretty(&settings).ok()?.replace('\n', eol) + eol))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    const OURS: &str = r#"\"C:/Apps/Horizon/horizon.exe\" hook"#;

    #[test]
    fn knows_horizons_commands() {
        for command in ["\"C:/Apps/Horizon/horizon.exe\" hook", r"C:\x\Horizon.EXE hook ", "horizon hook"] {
            assert!(hook_exe(command).is_some(), "{command}");
        }
        for command in ["myhorizon.exe hook", "horizon.exe", "horizon.exe webhook", "echo horizon.exe hook.sh", "npm run hook"] {
            assert_eq!(hook_exe(command), None, "{command}");
        }
    }

    #[test]
    fn takes_out_only_horizons_hooks_and_keeps_the_order() {
        let text = format!(
            r#"{{"permissions":{{"allow":["Bash(ls:*)"]}},"hooks":{{
            "SessionStart":[{{"hooks":[{{"type":"command","command":"{OURS}"}}]}}],
            "PostToolUse":[{{"matcher":"Edit","hooks":[{{"type":"command","command":"mine.sh"}},{{"type":"command","command":"{OURS}"}}]}}],
            "Stop":[]}},"env":{{"A":"1"}}}}"#
        );
        let next = without_hooks(&text, |_| true).unwrap().unwrap();
        let expected = serde_json::json!({"permissions": {"allow": ["Bash(ls:*)"]}, "hooks": {
            "PostToolUse": [{"matcher": "Edit", "hooks": [{"type": "command", "command": "mine.sh"}]}], "Stop": []}, "env": {"A": "1"}});
        assert_eq!(serde_json::from_str::<Value>(&next).unwrap(), expected);
        let at = |key: &str| next.find(key).unwrap();
        assert!(at("permissions") < at("\"hooks\"") && at("\"hooks\"") < at("env"), "{next}");
        // Run again, there's nothing left to do.
        assert_eq!(without_hooks(&next, |_| true), None);
    }

    #[test]
    fn leaves_alone_what_it_should() {
        let hooks = format!(r#"{{"hooks":{{"SessionEnd":[{{"hooks":[{{"type":"command","command":"{OURS}"}}]}}]}}}}"#);
        assert_eq!(without_hooks(&hooks, |_| true), Some(None), "only Horizon's hooks: the file goes");
        assert_eq!(without_hooks(&hooks, |_| false), None, "another Horizon that's still installed");
        for text in ["", "not json", "[]", "{}", r#"{"hooks":[]}"#, r#"{"hooks":{"Stop":"x"}}"#] {
            assert_eq!(without_hooks(text, |_| true), None, "{text}");
        }
    }

    #[test]
    fn cleans_every_listed_project() {
        let dir = std::env::temp_dir().join(format!("horizon-test-uninstall-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let exe = dir.join("horizon.exe");
        let other = dir.join("dev").join("horizon.exe");
        fs::create_dir_all(dir.join("dev")).unwrap();
        fs::write(&exe, "").unwrap();
        fs::write(&other, "").unwrap();
        let slashes = |p: &Path| p.to_string_lossy().replace('\\', "/");
        let settings = |exe: &str| format!(r#"{{"hooks":{{"SessionStart":[{{"hooks":[{{"type":"command","command":"\"{exe}\" hook"}}]}}]}}}}"#);
        let make = |name: &str, text: &str| {
            fs::create_dir_all(dir.join(name).join(".claude")).unwrap();
            fs::write(dir.join(name).join(".claude/settings.local.json"), text).unwrap();
        };
        make("installed", &settings(&slashes(&exe).to_uppercase()));
        make("gone", &settings("Z:/nowhere/horizon.exe"));
        make("dev-build", &settings(&slashes(&other)));
        make("broken", "{oops");
        let projects: Vec<_> = ["installed", "gone", "dev-build", "broken", "missing"]
            .iter()
            .map(|n| serde_json::json!({"path": slashes(&dir.join(n))}))
            .collect();
        fs::write(dir.join("config.json"), serde_json::json!({"projects": projects}).to_string()).unwrap();

        clean(&dir.join("config.json"), &exe);
        assert!(!dir.join("installed/.claude").exists());
        assert!(!dir.join("gone/.claude").exists());
        assert_eq!(fs::read_to_string(dir.join("dev-build/.claude/settings.local.json")).unwrap(), settings(&slashes(&other)));
        assert_eq!(fs::read_to_string(dir.join("broken/.claude/settings.local.json")).unwrap(), "{oops");
        clean(&dir.join("no-config.json"), &exe);
        fs::remove_dir_all(dir).unwrap();
    }
}
