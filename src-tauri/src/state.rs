use std::collections::HashMap;
use std::sync::{Arc, Mutex as StdMutex};
use tokio::sync::Mutex;
use zeroize::Zeroize;

/// Holds the derived encryption key in memory.
/// This is ZEROized when the app locks.
pub struct EncryptionKey(pub Vec<u8>);

impl Drop for EncryptionKey {
    fn drop(&mut self) {
        self.0.zeroize();
    }
}

/// Global application state shared across Tauri commands.
pub struct AppState {
    /// The 32-byte Argon2id-derived key — None when locked
    pub key: Arc<Mutex<Option<EncryptionKey>>>,
    /// The reqwest HTTP client (reused for connection pooling)
    pub http_client: reqwest::Client,
    /// Failed attempt counter for brute-force protection
    pub failed_attempts: Arc<Mutex<u32>>,
    /// In-memory credential cache: site_id → app_password.
    /// This is the primary lookup — the OS keychain is the persistent backing store.
    /// Windows Credential Manager can have a short delay between write and read,
    /// so we always keep a session-local copy here to avoid "No matching entry" errors.
    pub credentials: Arc<StdMutex<HashMap<String, String>>>,
}

impl AppState {
    pub fn new() -> Self {
        let http_client = reqwest::Client::builder()
            .use_rustls_tls()
            .danger_accept_invalid_certs(false)
            .build()
            .expect("Failed to build HTTP client");

        AppState {
            key: Arc::new(Mutex::new(None)),
            http_client,
            failed_attempts: Arc::new(Mutex::new(0)),
            credentials: Arc::new(StdMutex::new(HashMap::new())),
        }
    }

    pub async fn is_locked(&self) -> bool {
        self.key.lock().await.is_none()
    }
}
