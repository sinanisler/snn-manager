use crate::state::AppState;
use tauri::State;
use keyring::Entry;
use serde_json::{Value, json};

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
    let short_id = &site_id[..8.min(site_id.len())];
    let key_name = keyring_name(&site_id);

    eprintln!("[KEYCHAIN] store_credential: siteId={short_id}... service={SERVICE} key={key_name}");

    // Write to OS keychain for persistence across restarts
    let entry = Entry::new(SERVICE, &key_name)
        .map_err(|e| {
            eprintln!("[KEYCHAIN] ERROR creating Entry for {short_id}: {e}");
            format!("Keychain error creating entry: {e}")
        })?;
    entry
        .set_password(&app_password)
        .map_err(|e| {
            eprintln!("[KEYCHAIN] ERROR set_password for {short_id}: {e}");
            format!("Failed to store credential: {e}")
        })?;

    eprintln!("[KEYCHAIN] OS keychain write OK for {short_id}");

    // Write to in-memory cache so it's immediately available this session
    if let Ok(mut cache) = state.credentials.lock() {
        cache.insert(site_id.clone(), app_password);
        eprintln!("[KEYCHAIN] in-memory cache write OK for {short_id} (cache size={})", cache.len());
    }
    Ok(())
}

/// Retrieve an Application Password.
/// Checks the in-memory cache first (fast, no OS round-trip), then falls back to
/// the OS keychain (needed after an app restart when the cache is cold).
pub fn get_credential(state: &AppState, site_id: &str) -> Result<String, String> {
    let short_id = &site_id[..8.min(site_id.len())];

    // Fast path: in-memory session cache
    if let Ok(cache) = state.credentials.lock() {
        if let Some(password) = cache.get(site_id) {
            eprintln!("[KEYCHAIN] cache HIT for {short_id} (cache size={})", cache.len());
            return Ok(password.clone());
        }
        eprintln!("[KEYCHAIN] cache MISS for {short_id} (cache size={}, keys: [{}])",
            cache.len(),
            cache.keys().map(|k| &k[..8.min(k.len())]).collect::<Vec<_>>().join(", ")
        );
    }

    // Slow path: OS keychain (first request after restart)
    let key_name = keyring_name(site_id);
    eprintln!("[KEYCHAIN] OS keychain lookup: service={SERVICE} key={key_name}");
    let entry = Entry::new(SERVICE, &key_name)
        .map_err(|e| {
            eprintln!("[KEYCHAIN] ERROR creating Entry: {e}");
            format!("Keychain error: {e}")
        })?;
    match entry.get_password() {
        Ok(password) => {
            eprintln!("[KEYCHAIN] OS keychain HIT for {short_id} — warming cache");
            // Warm the cache for subsequent calls
            if let Ok(mut cache) = state.credentials.lock() {
                cache.insert(site_id.to_string(), password.clone());
            }
            Ok(password)
        }
        Err(e) => {
            eprintln!("[KEYCHAIN] OS keychain MISS for {short_id}: {e}");
            Err(format!(
                "Failed to read credential: {e} [siteId={short_id}..., service={SERVICE}, key={key_name}]"
            ))
        }
    }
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

/// Return a diagnostic snapshot of the credential subsystem.
/// Shows lock state, cache contents (IDs only, no passwords), and whether each
/// cached site also has a valid OS keychain entry.
#[tauri::command]
pub async fn get_app_diagnostics(state: State<'_, AppState>) -> Result<Value, String> {
    let is_locked = state.is_locked().await;

    let cache_keys: Vec<String> = if let Ok(cache) = state.credentials.lock() {
        cache.keys().cloned().collect()
    } else {
        vec![]
    };

    // Check each cached site against the OS keychain
    let keychain_checks: Vec<Value> = cache_keys.iter().map(|site_id| {
        let short_id = &site_id[..8.min(site_id.len())];
        let key_name = keyring_name(site_id);
        let in_keychain = Entry::new(SERVICE, &key_name)
            .ok()
            .and_then(|e| e.get_password().ok())
            .is_some();
        json!({
            "siteId": format!("{short_id}..."),
            "inMemoryCache": true,
            "inOsKeychain": in_keychain,
            "keychainKey": key_name,
        })
    }).collect();

    // Also list any sites in OS keychain that are NOT in cache (stale from prev session)
    Ok(json!({
        "isLocked": is_locked,
        "cacheSize": cache_keys.len(),
        "credentials": keychain_checks,
        "service": SERVICE,
    }))
}
