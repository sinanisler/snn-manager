mod commands;
mod state;

use state::AppState;
use tauri::Manager;
use commands::auth::{
    is_first_run, check_locked, setup_master_password, unlock_app, lock_app, get_failed_attempts,
};
use commands::http::{
    wp_request, wp_request_with_headers, test_site_connection,
    verify_credentials, verify_credentials_direct, wp_upload_media,
};
use commands::keychain::{store_credential, delete_credential, get_app_diagnostics};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState::new())
        .setup(|app| {
            // Store the app data directory in AppState so get_credential can
            // read/write encrypted credential files without needing AppHandle.
            if let Ok(dir) = app.path().app_data_dir() {
                if let Ok(mut d) = app.state::<AppState>().app_data_dir.lock() {
                    *d = Some(dir);
                }
            }
            Ok(())
        })
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            // Auth
            is_first_run,
            check_locked,
            setup_master_password,
            unlock_app,
            lock_app,
            get_failed_attempts,
            // HTTP
            wp_request,
            wp_request_with_headers,
            test_site_connection,
            verify_credentials,
            verify_credentials_direct,
            wp_upload_media,
            // Keychain
            store_credential,
            delete_credential,
            get_app_diagnostics,
        ])
        .run(tauri::generate_context!())
        .expect("error while running SNN WordPress Manager");
}
