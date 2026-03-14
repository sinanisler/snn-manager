import { invoke } from "@tauri-apps/api/core";
import { parseWpError } from "../lib/utils";
import { debugLog } from "../lib/debug";
import { useSessionStore } from "../store/session";
import type { WPSite, PaginatedResponse } from "../types/wordpress";

export interface WpRequestOptions {
  site: WPSite;
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  endpoint: string;
  body?: Record<string, unknown>;
  queryParams?: Array<[string, string]>;
}

/** Returns true if the error message indicates a missing / lost keychain credential */
function isCredentialMissingError(msg: string): boolean {
  return (
    msg.includes("matching entry") ||
    msg.includes("No matching entry") ||
    msg.includes("Failed to read credential")
  );
}

/** Fetch the Rust-side credential/lock diagnostic snapshot and log it */
async function logCredentialDiagnostics(siteId: string) {
  try {
    const diag = await invoke<{
      isLocked: boolean;
      cacheSize: number;
      credentials: Array<{ siteId: string; inMemoryCache: boolean; inOsKeychain: boolean; keychainKey: string }>;
      service: string;
    }>("get_app_diagnostics");

    const siteShort = siteId.slice(0, 8);
    const match = diag.credentials.find((c) => c.siteId.startsWith(siteShort));

    debugLog.warn(
      `DIAG locked=${diag.isLocked} cacheSize=${diag.cacheSize} ` +
      `siteId=${siteShort}... ` +
      (match
        ? `inCache=${match.inMemoryCache} inKeychain=${match.inOsKeychain} key=${match.keychainKey}`
        : `siteId NOT in cache (cached IDs: [${diag.credentials.map((c) => c.siteId).join(", ")}])`
      )
    );
  } catch (e) {
    debugLog.warn(`DIAG call failed: ${parseWpError(e)}`);
  }
}

/** All WP REST API calls go through this single function */
export async function wpRequest<T = unknown>(opts: WpRequestOptions): Promise<T> {
  const siteShort = opts.site.id.slice(0, 8);
  debugLog.debug(`WP ${opts.method} ${opts.endpoint} [site: ${siteShort}... url: ${opts.site.url} user: ${opts.site.username}]`);
  try {
    const result = await invoke<T>("wp_request", {
      siteId: opts.site.id,
      siteUrl: opts.site.url,
      username: opts.site.username,
      method: opts.method,
      endpoint: opts.endpoint,
      body: opts.body ?? null,
      queryParams: opts.queryParams ?? null,
    });
    return result;
  } catch (error) {
    const msg = parseWpError(error);
    debugLog.error(`WP ${opts.method} ${opts.endpoint} FAILED: ${msg}`);
    if (isCredentialMissingError(msg)) {
      await logCredentialDiagnostics(opts.site.id);
      // Trigger the in-app recovery modal so user can re-enter their App Password
      useSessionStore.getState().setReAuthNeeded(opts.site.id);
    }
    throw new Error(msg);
  }
}

/** WP REST call that returns data + pagination headers */
export async function wpRequestPaginated<T = unknown>(
  opts: WpRequestOptions
): Promise<PaginatedResponse<T>> {
  const siteShort = opts.site.id.slice(0, 8);
  debugLog.debug(`WP ${opts.method} ${opts.endpoint} (paginated) [site: ${siteShort}... url: ${opts.site.url} user: ${opts.site.username}]`);
  try {
    const result = await invoke<{ data: T[]; total: number; totalPages: number }>(
      "wp_request_with_headers",
      {
        siteId: opts.site.id,
        siteUrl: opts.site.url,
        username: opts.site.username,
        method: opts.method,
        endpoint: opts.endpoint,
        body: opts.body ?? null,
        queryParams: opts.queryParams ?? null,
      }
    );
    return result;
  } catch (error) {
    const msg = parseWpError(error);
    debugLog.error(`WP ${opts.method} ${opts.endpoint} (paginated) FAILED: ${msg}`);
    if (isCredentialMissingError(msg)) {
      await logCredentialDiagnostics(opts.site.id);
      useSessionStore.getState().setReAuthNeeded(opts.site.id);
    }
    throw new Error(msg);
  }
}

/** Test if a site's REST API is reachable */
export async function testSiteConnection(url: string) {
  debugLog.info(`Testing site connection: ${url}`);
  try {
    const result = await invoke("test_site_connection", { url });
    debugLog.info(`Site connection OK: ${url}`);
    return { success: true, data: result };
  } catch (error) {
    const msg = parseWpError(error);
    debugLog.warn(`Site connection failed for ${url}: ${msg}`);
    return { success: false, error: msg };
  }
}

/** Verify credentials by calling /wp/v2/users/me (reads password from OS keychain) */
export async function verifyCredentials(siteId: string, siteUrl: string, username: string) {
  try {
    const result = await invoke("verify_credentials", { siteId, siteUrl, username });
    return { success: true, data: result };
  } catch (error) {
    return { success: false, error: parseWpError(error) };
  }
}

/**
 * Verify credentials during onboarding — passes the password directly to Rust for a
 * one-time check WITHOUT first storing in keychain. This avoids the store-then-read
 * race condition that causes "No matching entry found" on some Windows systems.
 * Store in keychain only AFTER this returns success.
 */
export async function verifyCredentialsDirect(siteUrl: string, username: string, appPassword: string) {
  debugLog.info(`Verifying credentials directly for ${siteUrl} (user: ${username})`);
  try {
    const result = await invoke("verify_credentials_direct", { siteUrl, username, appPassword });
    debugLog.info(`Credentials verified OK for ${siteUrl}`);
    return { success: true, data: result };
  } catch (error) {
    const msg = parseWpError(error);
    debugLog.error(`Credential verification failed for ${siteUrl}: ${msg}`);
    return { success: false, error: msg };
  }
}

// Auth commands
export const auth = {
  isFirstRun: () => invoke<boolean>("is_first_run"),
  checkLocked: () => invoke<boolean>("check_locked"),
  setupMasterPassword: (password: string) =>
    invoke<void>("setup_master_password", { password }),
  unlockApp: (password: string) => invoke<void>("unlock_app", { password }),
  lockApp: () => invoke<void>("lock_app"),
  getFailedAttempts: () => invoke<number>("get_failed_attempts"),
};

// Keychain commands
export const keychain = {
  store: async (siteId: string, appPassword: string) => {
    debugLog.info(`Keychain: storing credential for siteId ${siteId.slice(0, 8)}...`);
    try {
      await invoke<void>("store_credential", { siteId, appPassword });
      debugLog.info(`Keychain: store OK for ${siteId.slice(0, 8)}...`);
    } catch (e) {
      const msg = parseWpError(e);
      debugLog.error(`Keychain: store FAILED for ${siteId.slice(0, 8)}...: ${msg}`);
      throw new Error(msg);
    }
  },
  delete: (siteId: string) => {
    debugLog.info(`Keychain: deleting credential for siteId ${siteId.slice(0, 8)}...`);
    return invoke<void>("delete_credential", { siteId });
  },
};

/** Fetch and log a full credential/lock diagnostic snapshot from Rust. */
export async function diagnoseCredentials(): Promise<void> {
  try {
    const diag = await invoke<{
      isLocked: boolean;
      cacheSize: number;
      credentials: Array<{ siteId: string; inMemoryCache: boolean; inOsKeychain: boolean; keychainKey: string }>;
      service: string;
    }>("get_app_diagnostics");
    debugLog.info(
      `DIAG SNAPSHOT: locked=${diag.isLocked} cacheSize=${diag.cacheSize} service=${diag.service}` +
      (diag.credentials.length
        ? `\n  credentials: ${diag.credentials.map((c) => `${c.siteId} cache=${c.inMemoryCache} keychain=${c.inOsKeychain} key=${c.keychainKey}`).join("\n  ")}`
        : "\n  no credentials in cache"
      )
    );
  } catch (e) {
    debugLog.warn(`diagnoseCredentials failed: ${parseWpError(e)}`);
  }
}
