use crate::state::AppState;
use tauri::State;
use keyring::Entry;

const SERVICE: &str = "snn-wordpress-manager";

fn keyring_name(site_id: &str) -> String {
    format!("{}/apppass", site_id)
}

/// Store an Application Password in the OS keychain AND in the in-memory cache.
/// The in-memory cache is the primary fast-path; the keychain persists across restarts.
#[tauri::command]
pub async fn store_credential(
    state: State<'_, AppState>,
    site_id: String,
    app_password: String,
) -> Result<(), String> {
    // Write to OS keychain for persistence across restarts
    let entry = Entry::new(SERVICE, &keyring_name(&site_id))
        .map_err(|e| format!("Keychain error: {e}"))?;
    entry
        .set_password(&app_password)
        .map_err(|e| format!("Failed to store credential: {e}"))?;

    // Write to in-memory cache so it's immediately available this session
    if let Ok(mut cache) = state.credentials.lock() {
        cache.insert(site_id, app_password);
    }
    Ok(())
}

/// Retrieve an Application Password.
/// Checks the in-memory cache first (fast, no OS round-trip), then falls back to
/// the OS keychain (needed after an app restart when the cache is cold).
pub fn get_credential(state: &AppState, site_id: &str) -> Result<String, String> {
    // Fast path: in-memory session cache
    if let Ok(cache) = state.credentials.lock() {
        if let Some(password) = cache.get(site_id) {
            return Ok(password.clone());
        }
    }
    // Slow path: OS keychain (first request after restart)
    let entry = Entry::new(SERVICE, &keyring_name(site_id))
        .map_err(|e| format!("Keychain error: {e}"))?;
    let password = entry
        .get_password()
        .map_err(|e| format!("Failed to read credential: {e}"))?;
    // Warm the cache for subsequent calls
    if let Ok(mut cache) = state.credentials.lock() {
        cache.insert(site_id.to_string(), password.clone());
    }
    Ok(password)
}

/// Delete an Application Password from the OS keychain AND the in-memory cache.
#[tauri::command]
pub async fn delete_credential(
    state: State<'_, AppState>,
    site_id: String,
) -> Result<(), String> {
    // Remove from in-memory cache
    if let Ok(mut cache) = state.credentials.lock() {
        cache.remove(&site_id);
    }
    // Remove from OS keychain
    let entry = Entry::new(SERVICE, &keyring_name(&site_id))
        .map_err(|e| format!("Keychain error: {e}"))?;
    entry
        .delete_credential()
        .map_err(|e| format!("Failed to delete credential: {e}"))?;
    Ok(())
}
