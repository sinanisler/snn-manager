use crate::state::{AppState, EncryptionKey};
use argon2::{Argon2, Algorithm, Version, Params};
use tauri::{Emitter, Manager, State};
use std::fs;
use std::path::PathBuf;

/// Argon2id parameters — 50MB memory, 3 iterations, 4 lanes
const ARGON2_MEMORY_KIB: u32 = 51200;  // 50 MB in KiB
const ARGON2_TIME_COST: u32 = 3;
const ARGON2_PARALLELISM: u32 = 4;
const ARGON2_OUTPUT_LEN: usize = 32;   // 256-bit key

fn salt_path(app_handle: &tauri::AppHandle) -> PathBuf {
    app_handle
        .path()
        .app_data_dir()
        .expect("Could not get app data dir")
        .join("salt.bin")
}

fn db_flag_path(app_handle: &tauri::AppHandle) -> PathBuf {
    app_handle
        .path()
        .app_data_dir()
        .expect("Could not get app data dir")
        .join("initialized.flag")
}

/// Derive a 32-byte key from password+salt using Argon2id
fn derive_key(password: &str, salt: &[u8]) -> Result<Vec<u8>, String> {
    let params = Params::new(
        ARGON2_MEMORY_KIB,
        ARGON2_TIME_COST,
        ARGON2_PARALLELISM,
        Some(ARGON2_OUTPUT_LEN),
    )
    .map_err(|e| format!("Argon2 params error: {e}"))?;

    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let mut output = vec![0u8; ARGON2_OUTPUT_LEN];
    argon2
        .hash_password_into(password.as_bytes(), salt, &mut output)
        .map_err(|e| format!("Argon2 KDF error: {e}"))?;

    Ok(output)
}

/// Check if the app has been set up (salt file exists)
#[tauri::command]
pub async fn is_first_run(app_handle: tauri::AppHandle) -> bool {
    !salt_path(&app_handle).exists()
}

/// Check if the app is currently locked
#[tauri::command]
pub async fn check_locked(state: State<'_, AppState>) -> Result<bool, String> {
    Ok(state.is_locked().await)
}

/// Create the master password on first run.
/// Generates a random salt, derives key, stores salt, marks DB flag.
#[tauri::command]
pub async fn setup_master_password(
    app_handle: tauri::AppHandle,
    state: State<'_, AppState>,
    password: String,
) -> Result<(), String> {
    use rand_core::{OsRng, RngCore};

    if password.len() < 8 {
        return Err("Password must be at least 8 characters".to_string());
    }

    // Generate a cryptographically random 32-byte salt
    let mut salt = vec![0u8; 32];
    OsRng.fill_bytes(&mut salt);

    // Derive the key
    let key_bytes = derive_key(&password, &salt)?;

    // Save the salt to disk (plaintext - not sensitive alone)
    let salt_file = salt_path(&app_handle);
    if let Some(parent) = salt_file.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create app dir: {e}"))?;
    }
    fs::write(&salt_file, &salt).map_err(|e| format!("Failed to write salt: {e}"))?;

    // Mark DB as initialized
    fs::write(db_flag_path(&app_handle), b"1")
        .map_err(|e| format!("Failed to write flag: {e}"))?;

    // Store the key in memory
    let mut key_guard = state.key.lock().await;
    *key_guard = Some(EncryptionKey(key_bytes));

    // Reset failed attempts
    let mut attempts = state.failed_attempts.lock().await;
    *attempts = 0;

    Ok(())
}

/// Unlock the app with the master password.
/// Returns the number of failed attempts if wrong.
#[tauri::command]
pub async fn unlock_app(
    app_handle: tauri::AppHandle,
    state: State<'_, AppState>,
    password: String,
) -> Result<(), String> {
    let salt_file = salt_path(&app_handle);
    if !salt_file.exists() {
        return Err("App not initialized — run setup first".to_string());
    }

    // Check attempt counter for brute-force delay
    let attempts = {
        let a = state.failed_attempts.lock().await;
        *a
    };

    let delay_ms: u64 = match attempts {
        0..=2 => 0,
        3..=4 => 300,
        5..=9 => 2000,
        10..=14 => 10000,
        15..=19 => 30000,
        _ => 60000,
    };

    if delay_ms > 0 {
        tokio::time::sleep(tokio::time::Duration::from_millis(delay_ms)).await;
    }

    let salt = fs::read(&salt_file).map_err(|e| format!("Failed to read salt: {e}"))?;
    let key_bytes = derive_key(&password, &salt)?;

    // Verify the key by attempting to open the DB
    // For now we store the key and validate on first DB operation
    // A simple validation: derive key and try opening the DB
    // We'll use a hint file: store a 16-byte HMAC of a known value encrypted with the key
    let verification_path = app_handle
        .path()
        .app_data_dir()
        .expect("app data dir")
        .join("verify.bin");

    if verification_path.exists() {
        // Verify: decrypt the stored check bytes
        let stored = fs::read(&verification_path)
            .map_err(|e| format!("Failed to read verify file: {e}"))?;
        // Simple XOR verification: stored = key ^ MAGIC
        const MAGIC: &[u8; 32] = b"SNN-WP-MANAGER-VERIFY-2025-MAGIC";
        let check: Vec<u8> = stored
            .iter()
            .zip(key_bytes.iter())
            .map(|(s, k)| s ^ k)
            .collect();
        if &check[..] != MAGIC {
            let mut attempts = state.failed_attempts.lock().await;
            *attempts += 1;
            return Err(format!(
                "Wrong password. Failed attempts: {}",
                *attempts
            ));
        }
    } else {
        // First unlock after setup — write verification blob
        const MAGIC: &[u8; 32] = b"SNN-WP-MANAGER-VERIFY-2025-MAGIC";
        let verify_data: Vec<u8> = MAGIC
            .iter()
            .zip(key_bytes.iter())
            .map(|(m, k)| m ^ k)
            .collect();
        fs::write(&verification_path, &verify_data)
            .map_err(|e| format!("Failed to write verify file: {e}"))?;
    }

    // Key is correct — store in memory
    let mut key_guard = state.key.lock().await;
    *key_guard = Some(EncryptionKey(key_bytes));

    // Reset failed attempts
    let mut attempts = state.failed_attempts.lock().await;
    *attempts = 0;

    Ok(())
}

/// Lock the app — zeroes the key from memory.
#[tauri::command]
pub async fn lock_app(
    state: State<'_, AppState>,
    app_handle: tauri::AppHandle,
) -> Result<(), String> {
    let mut key_guard = state.key.lock().await;
    *key_guard = None; // Drop triggers Zeroize

    // Emit locked event to frontend
    app_handle
        .emit("app:locked", ())
        .map_err(|e| format!("Failed to emit lock event: {e}"))?;

    Ok(())
}

/// Get the number of failed unlock attempts (for UI)
#[tauri::command]
pub async fn get_failed_attempts(state: State<'_, AppState>) -> Result<u32, String> {
    Ok(*state.failed_attempts.lock().await)
}
