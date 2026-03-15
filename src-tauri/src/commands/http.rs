use crate::state::AppState;
use crate::commands::keychain::get_credential;
use tauri::State;
use serde_json::Value;

/// Core HTTP command — ALL WordPress API requests go through here.
/// Credentials are read from the OS keychain in Rust and NEVER exposed to JS.
#[tauri::command]
pub async fn wp_request(
    state: State<'_, AppState>,
    site_id: String,
    site_url: String,
    username: String,
    method: String,
    endpoint: String,
    body: Option<Value>,
    query_params: Option<Vec<(String, String)>>,
) -> Result<Value, String> {
    // Guard: app must be unlocked
    if state.is_locked().await {
        return Err("App is locked — please unlock first".to_string());
    }

    // Read credential (cache → encrypted file → OS keychain migration)
    let app_password = get_credential(&state, &site_id).await?;

    // Strip spaces from app password (WordPress displays them in groups of 4)
    let clean_password = app_password.replace(' ', "");

    // Build Basic Auth header
    let credentials = format!("{}:{}", username, clean_password);
    let encoded = base64::Engine::encode(
        &base64::engine::general_purpose::STANDARD,
        credentials.as_bytes(),
    );
    let auth_header = format!("Basic {}", encoded);

    // Build the full URL
    let base = site_url.trim_end_matches('/');
    let ep = endpoint.trim_start_matches('/');
    let full_url = format!("{}/{}", base, ep);

    // Build request
    let http_method = match method.to_uppercase().as_str() {
        "GET" => reqwest::Method::GET,
        "POST" => reqwest::Method::POST,
        "PUT" => reqwest::Method::PUT,
        "PATCH" => reqwest::Method::PATCH,
        "DELETE" => reqwest::Method::DELETE,
        _ => return Err(format!("Unsupported HTTP method: {}", method)),
    };

    let mut req = state
        .http_client
        .request(http_method, &full_url)
        .header("Authorization", auth_header)
        .header("User-Agent", "SNN-WordPress-Manager/1.0");

    if let Some(params) = query_params {
        req = req.query(&params);
    }

    if let Some(body_data) = body {
        req = req.json(&body_data);
    }

    let response = req
        .send()
        .await
        .map_err(|e| format!("HTTP request failed: {e}"))?;

    let status = response.status();
    let status_code = status.as_u16();

    if status.is_success() {
        let json: Value = response
            .json()
            .await
            .unwrap_or(Value::Null);
        Ok(json)
    } else {
        let error_body = response
            .text()
            .await
            .unwrap_or_else(|_| "Unknown error".to_string());
        Err(format!("HTTP {}: {}", status_code, error_body))
    }
}

/// Perform a WP API request and return the response WITH headers (for pagination)
#[tauri::command]
pub async fn wp_request_with_headers(
    state: State<'_, AppState>,
    site_id: String,
    site_url: String,
    username: String,
    method: String,
    endpoint: String,
    body: Option<Value>,
    query_params: Option<Vec<(String, String)>>,
) -> Result<Value, String> {
    if state.is_locked().await {
        return Err("App is locked".to_string());
    }

    let app_password = get_credential(&state, &site_id).await?;
    let clean_password = app_password.replace(' ', "");
    let credentials = format!("{}:{}", username, clean_password);
    let encoded = base64::Engine::encode(
        &base64::engine::general_purpose::STANDARD,
        credentials.as_bytes(),
    );
    let auth_header = format!("Basic {}", encoded);

    let base = site_url.trim_end_matches('/');
    let ep = endpoint.trim_start_matches('/');
    let full_url = format!("{}/{}", base, ep);

    let http_method = match method.to_uppercase().as_str() {
        "GET" => reqwest::Method::GET,
        "POST" => reqwest::Method::POST,
        "PATCH" => reqwest::Method::PATCH,
        "DELETE" => reqwest::Method::DELETE,
        _ => return Err(format!("Unsupported method: {}", method)),
    };

    let mut req = state
        .http_client
        .request(http_method, &full_url)
        .header("Authorization", auth_header)
        .header("User-Agent", "SNN-WordPress-Manager/1.0");

    if let Some(params) = query_params {
        req = req.query(&params);
    }
    if let Some(body_data) = body {
        req = req.json(&body_data);
    }

    let response = req.send().await.map_err(|e| format!("HTTP error: {e}"))?;
    let status = response.status();

    // Extract pagination headers
    let total = response
        .headers()
        .get("X-WP-Total")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(0);
    let total_pages = response
        .headers()
        .get("X-WP-TotalPages")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(1);

    if status.is_success() {
        let data: Value = response.json().await.unwrap_or(Value::Null);
        Ok(serde_json::json!({
            "data": data,
            "total": total,
            "totalPages": total_pages
        }))
    } else {
        let err = response.text().await.unwrap_or_default();
        Err(format!("HTTP {}: {}", status.as_u16(), err))
    }
}

/// Test REST API reachability before adding a site
#[tauri::command]
pub async fn test_site_connection(
    state: State<'_, AppState>,
    url: String,
) -> Result<Value, String> {
    // Enforce HTTPS
    if !url.starts_with("https://") {
        return Err("HTTPS_REQUIRED".to_string());
    }

    let base = url.trim_end_matches('/');
    let rest_url = format!("{}/wp-json/", base);

    let response = state
        .http_client
        .get(&rest_url)
        .timeout(std::time::Duration::from_secs(10))
        .send()
        .await
        .map_err(|_| "CONNECTION_FAILED".to_string())?;

    match response.status().as_u16() {
        200 => {
            let json: Value = response.json().await
                .map_err(|_| "INVALID_RESPONSE".to_string())?;
            Ok(json)
        }
        404 => Err("REST_API_NOT_FOUND".to_string()),
        403 => Err("REST_API_FORBIDDEN".to_string()),
        _ => Err(format!("HTTP_{}", response.status().as_u16())),
    }
}

/// Verify credentials by calling /wp/v2/users/me (reads password from OS keychain)
#[tauri::command]
pub async fn verify_credentials(
    state: State<'_, AppState>,
    site_id: String,
    site_url: String,
    username: String,
) -> Result<Value, String> {
    let app_password = get_credential(&state, &site_id).await?;
    let clean_password = app_password.replace(' ', "");
    let credentials = format!("{}:{}", username, clean_password);
    let encoded = base64::Engine::encode(
        &base64::engine::general_purpose::STANDARD,
        credentials.as_bytes(),
    );
    let auth_header = format!("Basic {}", encoded);

    let base = site_url.trim_end_matches('/');
    let url = format!("{}/wp-json/wp/v2/users/me", base);

    let response = state
        .http_client
        .get(&url)
        .header("Authorization", auth_header)
        .header("User-Agent", "SNN-WordPress-Manager/1.0")
        .timeout(std::time::Duration::from_secs(15))
        .send()
        .await
        .map_err(|e| format!("CONNECTION_FAILED: {e}"))?;

    match response.status().as_u16() {
        200 => {
            let json: Value = response.json().await
                .map_err(|_| "INVALID_RESPONSE".to_string())?;
            Ok(json)
        }
        401 => Err("INVALID_CREDENTIALS".to_string()),
        403 => Err("APP_PASSWORDS_DISABLED".to_string()),
        _ => Err(format!("HTTP_{}", response.status().as_u16())),
    }
}

/// Verify credentials directly with a provided password — used during onboarding ONLY.
/// This avoids the store-then-immediately-read keychain pattern which can be unreliable
/// on some Windows systems. The password is passed once over IPC for verification,
/// then stored in the keychain only after successful verification.
#[tauri::command]
pub async fn verify_credentials_direct(
    state: State<'_, AppState>,
    site_url: String,
    username: String,
    app_password: String,
) -> Result<Value, String> {
    // Strip spaces (WordPress displays them in groups of 4)
    let clean_password = app_password.replace(' ', "");
    let credentials = format!("{}:{}", username, clean_password);
    let encoded = base64::Engine::encode(
        &base64::engine::general_purpose::STANDARD,
        credentials.as_bytes(),
    );
    let auth_header = format!("Basic {}", encoded);

    let base = site_url.trim_end_matches('/');
    let url = format!("{}/wp-json/wp/v2/users/me", base);

    let response = state
        .http_client
        .get(&url)
        .header("Authorization", auth_header)
        .header("User-Agent", "SNN-WordPress-Manager/1.0")
        .timeout(std::time::Duration::from_secs(15))
        .send()
        .await
        .map_err(|e| format!("CONNECTION_FAILED: {e}"))?;

    let status_code = response.status().as_u16();
    // Always read the body — WP error JSON contains the exact reason
    let body = response.text().await.unwrap_or_else(|_| String::new());

    match status_code {
        200 => {
            let json: Value = serde_json::from_str(&body)
                .map_err(|_| "INVALID_RESPONSE: Server returned non-JSON data".to_string())?;
            Ok(json)
        }
        401 => Err(format!("HTTP_401: {}", body)),
        403 => Err(format!("HTTP_403: {}", body)),
        404 => Err(format!("HTTP_404: {}", body)),
        429 => Err(format!("HTTP_429: {}", body)),
        500 | 502 | 503 => Err(format!("HTTP_{}: Server error — {}", status_code, body)),
        _ => Err(format!("HTTP_{}: {}", status_code, body)),
    }
}

/// Upload a file to WordPress media library
#[tauri::command]
pub async fn wp_upload_media(
    state: State<'_, AppState>,
    site_id: String,
    site_url: String,
    username: String,
    file_path: String,
    file_name: String,
    mime_type: String,
) -> Result<Value, String> {
    if state.is_locked().await {
        return Err("App is locked".to_string());
    }

    let app_password = get_credential(&state, &site_id).await?;
    let clean_password = app_password.replace(' ', "");
    let credentials = format!("{}:{}", username, clean_password);
    let encoded = base64::Engine::encode(
        &base64::engine::general_purpose::STANDARD,
        credentials.as_bytes(),
    );
    let auth_header = format!("Basic {}", encoded);

    let file_bytes = std::fs::read(&file_path)
        .map_err(|e| format!("Failed to read file: {e}"))?;

    let base = site_url.trim_end_matches('/');
    let url = format!("{}/wp-json/wp/v2/media", base);

    let part = reqwest::multipart::Part::bytes(file_bytes)
        .file_name(file_name.clone())
        .mime_str(&mime_type)
        .map_err(|e| format!("MIME error: {e}"))?;

    let form = reqwest::multipart::Form::new().part("file", part);

    let response = state
        .http_client
        .post(&url)
        .header("Authorization", auth_header)
        .header("User-Agent", "SNN-WordPress-Manager/1.0")
        .header("Content-Disposition", format!("attachment; filename=\"{}\"", file_name))
        .multipart(form)
        .send()
        .await
        .map_err(|e| format!("Upload failed: {e}"))?;

    if response.status().is_success() {
        let json: Value = response.json().await.unwrap_or(Value::Null);
        Ok(json)
    } else {
        let status = response.status();
        let err = response.text().await.unwrap_or_default();
        Err(format!("Upload HTTP {}: {}", status, err))
    }
}
