mod check;
mod claude;
mod files;
mod git;
pub mod hook;
mod inspect;
pub mod uninstall;
mod watch;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(watch::ProjectWatcher::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            files::read_config,
            files::write_config,
            files::read_project,
            files::write_roadmap,
            files::read_notes,
            files::write_notes,
            files::create_project,
            inspect::inspect_folder,
            files::write_project_json,
            files::horizon_files,
            files::show_folder,
            files::trash_horizon_data,
            claude::open_horizon_file,
            claude::read_claude_md,
            claude::write_claude_md,
            claude::open_in_vscode,
            claude::open_claude,
            claude::read_claude_settings,
            claude::write_claude_settings,
            claude::read_claude_skill,
            claude::write_claude_skill,
            claude::horizon_exe,
            claude::vscode_path,
            check::claude_check,
            hook::ignore_claude_log,
            watch::watch_projects,
            watch::append_log,
            watch::read_log,
            git::git_log,
            git::git_status,
            git::git_ignores,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Horizon");
}
