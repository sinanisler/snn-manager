use crate::state::AppState;
use tauri::State;
use serde_json::{Value, json};
use aes_gcm::{Aes256Gcm, Nonce, aead::{Aead, KeyInit}};
use rand_core::{OsRng, RngCore};
use std::fs;
use std::path::Path;

fn cred_file_path(app_data_dir: &Path, site_id: &str) -> std::path::PathBuf {
    app_data_dir.join("credentials").join(format!("{}.enc", site_id))
}

/// Encrypt plaintext with AES-256-GCM. Returns `[12-byte nonce || ciphertext]`.
fn encrypt_credential(key_bytes: &[u8], plaintext: &str) -> Result<Vec<u8>, String> {
    let cipher = Aes256Gcm::new_from_slice(key_bytes)
        .map_err(|e| format!("Cipher init: {e}"))?;
    let mut nonce_bytes = [0u8; 12];
    OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);
    let ciphertext = cipher
        .encrypt(nonce, plaintext.as_bytes())
        .map_err(|e| format!("Encrypt failed: {e}"))?;
    let mut out = nonce_bytes.to_vec();
    out.extend_from_slice(&ciphertext);
    Ok(out)
}

/// Decrypt `[12-byte nonce || ciphertext]` with AES-256-GCM.
fn decrypt_credential(key_bytes: &[u8], data: &[u8]) -> Result<String, String> {
    if data.len() < 13 {
        return Err("Credential data too short".to_string());
    }
    let cipher = Aes256Gcm::new_from_slice(key_bytes)
        .map_err(|e| format!("Cipher init: {e}"))?;
    let (nonce_bytes, ciphertext) = data.split_at(12);
    cipher
        .decrypt(Nonce::from_slice(nonce_bytes), ciphertext)
        .map_err(|_| "Decrypt failed — wrong master password or corrupted data".to_string())
        .and_then(|b| String::from_utf8(b).map_err(|_| "UTF-8 decode failed".to_string()))
}

/// Store an Application Password: AES-256-GCM encrypt with master key → write to
/// `<app_data_dir>/credentials/<siteId>.enc`. Also warm the in-memory cache.
#[tauri::command]
pub async fn store_credential(
    state: State<'_, AppState>,
    site_id: String,
    app_password: String,
) -> Result<(), String> {
    let short_id = &site_id[..8.min(site_id.len())];

    let key_guard = state.key.lock().await;
    let key = key_guard
        .as_ref()
        .ok_or("App is locked — unlock before storing credentials")?;

    let app_data_dir = {
        let guard = state.app_data_dir.lock()
            .map_err(|_| "State lock poisoned".to_string())?;
        (*guard).clone().ok_or("App data directory not initialized")?
    };

    let encrypted = encrypt_credential(&key.0, &app_password)?;
    let cred_dir = app_data_dir.join("credentials");
    fs::create_dir_all(&cred_dir)
        .map_err(|e| format!("Cannot create credentials directory: {e}"))?;
    fs::write(cred_file_path(&app_data_dir, &site_id), &encrypted)
        .map_err(|e| format!("Cannot write credential file: {e}"))?;
    eprintln!("[CRED] Saved encrypted credential for {short_id}...");

    if let Ok(mut cache) = state.credentials.lock() {
        cache.insert(site_id.clone(), app_password);
        eprintln!("[CRED] Cache warmed for {short_id}... (size={})", cache.len());
    }

    Ok(())
}

/// Retrieve an Application Password.
/// Lookup order: 1) in-memory cache  2) encrypted disk file
pub async fn get_credential(state: &AppState, site_id: &str) -> Result<String, String> {
    let short_id = &site_id[..8.min(site_id.len())];

    // 1. In-memory cache (hot path)
    if let Ok(cache) = state.credentials.lock() {
        if let Some(pw) = cache.get(site_id) {
            eprintln!("[CRED] Cache HIT for {short_id}...");
            return Ok(pw.clone());
        }
        eprintln!("[CRED] Cache MISS for {short_id}... (cache size={})", cache.len());
    }

    // 2. Encrypted file (survives Rust binary restarts and dev rebuilds)
    let app_data_dir_opt: Option<std::path::PathBuf> = state
        .app_data_dir
        .lock()
        .ok()
        .and_then(|g| (*g).clone());

    if let Some(ref app_data_dir) = app_data_dir_opt {
        let cred_file = cred_file_path(app_data_dir, site_id);
        if cred_file.exists() {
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
        }
    }

    Err("No credential found for this site — please re-enter your Application Password".to_string())
}

/// Delete a credential from both the in-memory cache and the encrypted file.
#[tauri::command]
pub async fn delete_credential(
    state: State<'_, AppState>,
    site_id: String,
) -> Result<(), String> {
    let short_id = &site_id[..8.min(site_id.len())];

    if let Ok(mut cache) = state.credentials.lock() {
        cache.remove(&site_id);
    }

    if let Ok(guard) = state.app_data_dir.lock() {
        if let Some(app_data_dir) = guard.as_ref() {
            let cred_file = cred_file_path(app_data_dir, &site_id);
            if cred_file.exists() {
                let _ = fs::remove_file(&cred_file);
                eprintln!("[CRED] Deleted encrypted file for {short_id}...");
            }
        }
    }

    Ok(())
}

/// Diagnostic snapshot — lock state, cache size, which sites have .enc files.
#[tauri::command]
pub async fn get_app_diagnostics(state: State<'_, AppState>) -> Result<Value, String> {
    let is_locked = state.is_locked().await;

    let cache_keys: Vec<String> = state.credentials.lock()
        .map(|c| c.keys().cloned().collect())
        .unwrap_or_default();

    let app_data_dir_opt: Option<std::path::PathBuf> = state.app_data_dir.lock()
        .ok()
        .and_then(|g| (*g).clone());

    let credentials: Vec<Value> = cache_keys.iter().map(|site_id| {
        let short_id = &site_id[..8.min(site_id.len())];
        let has_file = app_data_dir_opt.as_ref()
            .map(|d| cred_file_path(d, site_id).exists())
            .unwrap_or(false);
        json!({
            "siteId": format!("{short_id}..."),
            "inMemoryCache": true,
            "hasEncryptedFile": has_file,
        })
    }).collect();

    Ok(json!({
        "isLocked": is_locked,
        "cacheSize": cache_keys.len(),
        "credentials": credentials,
    }))
}

