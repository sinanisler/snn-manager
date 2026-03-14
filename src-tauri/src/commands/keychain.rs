use crate::state::AppState;
use tauri::State;
use keyring::Entry;

const SERVICE: &str = "snn-wordpress-manager";

fn keyring_name(site_id: &str) -> String {
    format!("{}/apppass", site_id)
}

/// Store an Application Password in the OS keychain
#[tauri::command]
pub async fn store_credential(
    _state: State<'_, AppState>,
    site_id: String,
    app_password: String,
) -> Result<(), String> {
    let entry = Entry::new(SERVICE, &keyring_name(&site_id))
        .map_err(|e| format!("Keychain error: {e}"))?;
    entry
        .set_password(&app_password)
        .map_err(|e| format!("Failed to store credential: {e}"))?;
    Ok(())
}

/// Retrieve an Application Password from the OS keychain (used by HTTP commands only)
pub fn get_credential(site_id: &str) -> Result<String, String> {
    let entry = Entry::new(SERVICE, &keyring_name(site_id))
        .map_err(|e| format!("Keychain error: {e}"))?;
    entry
        .get_password()
        .map_err(|e| format!("Failed to read credential: {e}"))
}

/// Delete an Application Password from the OS keychain
#[tauri::command]
pub async fn delete_credential(
    _state: State<'_, AppState>,
    site_id: String,
) -> Result<(), String> {
    let entry = Entry::new(SERVICE, &keyring_name(&site_id))
        .map_err(|e| format!("Keychain error: {e}"))?;
    entry
        .delete_credential()
        .map_err(|e| format!("Failed to delete credential: {e}"))?;
    Ok(())
}
