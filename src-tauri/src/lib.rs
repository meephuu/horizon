mod claude;
mod files;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            files::read_config,
            files::write_config,
            files::read_project,
            files::write_roadmap,
            files::create_project,
            files::write_project_json,
            claude::read_claude_md,
            claude::write_claude_md,
            claude::open_in_vscode,
            claude::open_claude,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Horizon");
}
