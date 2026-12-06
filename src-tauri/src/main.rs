// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // `horizon.exe hook` is run by Claude Code's hooks: log the event and exit, without a window.
    if std::env::args_os().nth(1).is_some_and(|a| a == "hook") {
        horizon_lib::hook::main();
    }
    horizon_lib::run()
}
