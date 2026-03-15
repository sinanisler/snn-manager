use crate::state::AppState;
use tauri::State;
use keyring::Entry;
use serde_json::{Value, json};
use aes_gcm::{Aes256Gcm, Nonce, aead::{Aead, KeyInit}};
use rand_core::{OsRng, RngCore};
use std::fs;
use std::path::Path;

const SERVICE: &str = "snn-wordpress-manager";

fn keyring_name(site_id: &str) -> String {
    format!("{}/apppass", site_id)
}

fn cred_file_path(app_data_dir: &Path, site_id: &str) -> std::path::PathBuf {
    app_data_dir.join("credentials").join(format!("{}.enc", site_id))
}

/// Encrypt a credential with AES-256-GCM. Returns `[12-byte nonce || ciphertext]`.
fn encrypt_credential(key_bytes: &[u8], plaintext: &str) -> Result<Vec<u8>, String> {
    if key_bytes.len() != 32 {
        return Err(format!("Key must be 32 bytes, got {}", key_bytes.len()));
    }
    let cipher = Aes256Gcm::new_from_slice(key_bytes)
        .map_err(|e| format!("Cipher init: {e}"))?;
    let mut nonce_bytes = [0u8; 12];
    OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);
    let ciphertext = cipher
        .encrypt(nonce, plaintext.as_bytes())
        .map_err(|e| format!("Encrypt: {e}"))?;
    let mut result = nonce_bytes.to_vec();
    result.extend_from_slice(&ciphertext);
    Ok(result)
}

/// Decrypt `[12-byte nonce || ciphertext]` with AES-256-GCM.
fn decrypt_credential(key_bytes: &[u8], data: &[u8]) -> Result<String, String> {
    if data.len() < 13 {
        return Err("Credential data too short".to_string());
    }
    let cipher = Aes256Gcm::new_from_slice(key_bytes)
        .map_err(|e| format!("Cipher init: {e}"))?;
    let (nonce_bytes, ciphertext) = data.split_at(12);
    let nonce = Nonce::from_slice(nonce_bytes);
    cipher
        .decrypt(nonce, ciphertext)
        .map_err(|_| "Decrypt failed — wrong master password or corrupted data".to_string())
        .and_then(|b| String::from_utf8(b).map_err(|_| "UTF-8 decode failed".to_string()))
}

/// Store an Application Password.
/// Encrypts with the master key (AES-256-GCM) and saves to disk —
/// survives app restarts and dev-mode Rust binary rebuilds without any OS keychain reads.
/// Also mirrors to OS keychain as a backup.
#[tauri::command]
pub async fn store_credential(
    state: State<'_, AppState>,
    site_id: String,
    app_password: String,
) -> Result<(), String> {
    let short_id = &site_id[..8.min(site_id.len())];

    // Get master key for encryption
    let key_guard = state.key.lock().await;
    let key = key_guard
        .as_ref()
        .ok_or("App is locked — unlock before storing credentials")?;

    // Get app data directory
    let app_data_dir = {
        let guard = state.app_data_dir.lock()
            .map_err(|_| "State lock poisoned".to_string())?;
        (*guard).clone().ok_or("App data directory not initialized")?
    };

    // Encrypt and write to disk
    let encrypted = encrypt_credential(&key.0, &app_password)?;
    let cred_dir = app_data_dir.join("credentials");
    fs::create_dir_all(&cred_dir)
        .map_err(|e| format!("Cannot create credentials directory: {e}"))?;
    let cred_file = cred_file_path(&app_data_dir, &site_id);
    fs::write(&cred_file, &encrypted)
        .map_err(|e| format!("Cannot write credential file: {e}"))?;
    eprintln!("[CRED] Encrypted credential saved for {short_id}...");

    // Warm in-memory cache
    if let Ok(mut cache) = state.credentials.lock() {
        cache.insert(site_id.clone(), app_password.clone());
        eprintln!("[CRED] Cache warmed for {short_id}... (size={})", cache.len());
    }

    // Mirror to OS keychain as backup (best-effort, non-fatal)
    if let Ok(entry) = Entry::new(SERVICE, &keyring_name(&site_id)) {
        let _ = entry.set_password(&app_password);
    }

    Ok(())
}

/// Retrieve an Application Password.
/// Lookup order: 1) in-memory cache  2) encrypted disk file  3) OS keychain (legacy migration)
pub async fn get_credential(state: &AppState, site_id: &str) -> Result<String, String> {
    let short_id = &site_id[..8.min(site_id.len())];

    // ── 1. In-memory cache (fastest path) ────────────────────────────────────
    if let Ok(cache) = state.credentials.lock() {
        if let Some(pw) = cache.get(site_id) {
            eprintln!("[CRED] Cache HIT for {short_id}...");
            return Ok(pw.clone());
        }
        eprintln!("[CRED] Cache MISS for {short_id}... (size={})", cache.len());
    }

    // ── 2. Encrypted file (survives Rust binary restarts / dev rebuilds) ─────
    let app_data_dir_opt: Option<std::path::PathBuf> = state
        .app_data_dir
        .lock()
        .ok()
        .and_then(|g| (*g).clone());

    if let Some(ref app_data_dir) = app_data_dir_opt {
        let cred_file = cred_file_path(app_data_dir, site_id);
        if cred_file.exists() {
            eprintln!("[CRED] Encrypted file found for {short_id}..., decrypting...");
            let key_guard = state.key.lock().await;
            if let Some(key) = key_guard.as_ref() {
                match fs::read(&cred_file) {
                    Ok(data) => match decrypt_credential(&key.0, &data) {
                        Ok(password) => {
                            eprintln!("[CRED] Decrypted OK for {short_id}... — warming cache");
                            if let Ok(mut cache) = state.credentials.lock() {
                                cache.insert(site_id.to_string(), password.clone());
                            }
                            return Ok(password);
                        }
                        Err(e) => eprintln!("[CRED] Decrypt error for {short_id}...: {e}"),
                    },
                    Err(e) => eprintln!("[CRED] File read error for {short_id}...: {e}"),
                }
            }
            // key_guard released here before step 3
        }
    }

    // ── 3. OS keychain (legacy fallback / auto-migration for existing setups) ─
    let key_name = keyring_name(site_id);
    eprintln!("[CRED] Trying OS keychain fallback for {short_id}...");
    let entry = Entry::new(SERVICE, &key_name).map_err(|_| {
        "No matching entry found for this site — please re-enter your Application Password"
            .to_string()
    })?;
    match entry.get_password() {
        Ok(password) => {
            eprintln!("[CRED] OS keychain HIT for {short_id}... — migrating to encrypted file");
            if let Ok(mut cache) = state.credentials.lock() {
                cache.insert(site_id.to_string(), password.clone());
            }
            // Migrate to encrypted file so future restarts skip the keychain entirely
            if let Some(app_data_dir) = app_data_dir_opt {
                let key_guard = state.key.lock().await;
                if let Some(key) = key_guard.as_ref() {
                    if let Ok(enc) = encrypt_credential(&key.0, &password) {
                        let cred_dir = app_data_dir.join("credentials");
                        if fs::create_dir_all(&cred_dir).is_ok() {
                            let _ = fs::write(cred_file_path(&app_data_dir, site_id), enc);
                            eprintln!("[CRED] Migrated {short_id}... from OS keychain to encrypted file");
                        }
                    }
                }
            }
            Ok(password)
        }
        Err(_) => Err(
            "No matching entry found for this site — please re-enter your Application Password"
                .to_string(),
        ),
    }
}

/// Delete a credential from all storage layers.
#[tauri::command]
pub async fn delete_credential(
    state: State<'_, AppState>,
    site_id: String,
) -> Result<(), String> {
    let short_id = &site_id[..8.min(site_id.len())];

    // In-memory cache
    if let Ok(mut cache) = state.credentials.lock() {
        cache.remove(&site_id);
    }

    // Encrypted file
    if let Ok(guard) = state.app_data_dir.lock() {
        if let Some(app_data_dir) = guard.as_ref() {
            let cred_file = cred_file_path(app_data_dir, &site_id);
            if cred_file.exists() {
                let _ = fs::remove_file(&cred_file);
                eprintln!("[CRED] Deleted encrypted file for {short_id}...");
            }
        }
    }

    // OS keychain (best-effort cleanup)
    if let Ok(entry) = Entry::new(SERVICE, &keyring_name(&site_id)) {
        let _ = entry.delete_credential();
    }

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
