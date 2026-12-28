// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // `horizon.exe hook` is run by Claude Code's hooks: log the event and exit, without a window.
    // `horizon.exe uninstall` is run by the uninstaller: take those hooks out again and exit.
    match std::env::args_os().nth(1).as_deref().and_then(|a| a.to_str()) {
        Some("hook") => horizon_lib::hook::main(),
        Some("uninstall") => horizon_lib::uninstall::main(),
        _ => {}
    }
    horizon_lib::run()
}
