import { useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { KeyRound, Eye, EyeOff, AlertTriangle, CheckCircle, X, Trash2 } from "lucide-react";
import { useSessionStore } from "../../store/session";
import { useSiteStore } from "../../store/sites";
import { verifyCredentialsDirect, keychain } from "../../api/client";
import { debugLog } from "../../lib/debug";
import { Button } from "./Button";

/**
 * Full-screen recovery modal shown when the OS keychain credential for the
 * active site has been lost (e.g. after an app rebuild or OS credential purge).
 * The user re-enters their WordPress Application Password to restore access.
 */
export function CredentialRecoveryModal() {
  const { reAuthSiteId, setReAuthNeeded } = useSessionStore();
  const { sites, removeSite } = useSiteStore();
  const queryClient = useQueryClient();

  const [appPassword, setAppPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const site = sites.find((s) => s.id === reAuthSiteId);

  const handleSubmit = useCallback(async () => {
    if (!appPassword || !site) return;
    setVerifying(true);
    setError("");

    const clean = appPassword.replace(/\s/g, "");
    debugLog.info(`[ReAuth] Verifying new App Password for site ${site.id.slice(0, 8)}...`);

    const result = await verifyCredentialsDirect(site.url, site.username, clean);
    if (!result.success) {
      debugLog.error(`[ReAuth] Verification failed: ${result.error}`);
      setError(result.error || "Invalid App Password — please check and try again.");
      setVerifying(false);
      return;
    }

    try {
      await keychain.store(site.id, clean);
      debugLog.info(`[ReAuth] Credential restored for ${site.id.slice(0, 8)}... — refreshing all queries`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      debugLog.error(`[ReAuth] Keychain store failed: ${msg}`);
      setError(`Failed to save credential: ${msg}`);
      setVerifying(false);
      return;
    }

    // Show brief success state, then dismiss and reload all data
    setDone(true);
    setTimeout(() => {
      setReAuthNeeded(null);
      setAppPassword("");
      setDone(false);
      queryClient.invalidateQueries();
    }, 1200);
  }, [appPassword, site, setReAuthNeeded, queryClient]);

  const handleDismiss = useCallback(() => {
    setReAuthNeeded(null);
    setAppPassword("");
    setError("");
  }, [setReAuthNeeded]);

  const handleRemoveSite = useCallback(async () => {
    if (!reAuthSiteId) return;
    try { await keychain.delete(reAuthSiteId); } catch { /* ignore if already gone */ }
    removeSite(reAuthSiteId);
    setReAuthNeeded(null);
  }, [reAuthSiteId, removeSite, setReAuthNeeded]);

  if (!reAuthSiteId || !site) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm"
      style={{ animation: "fadeIn 150ms ease" }}
    >
      <div
        className="w-full max-w-md mx-4 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl shadow-2xl overflow-hidden"
        style={{ animation: "scaleIn 150ms ease" }}
      >
        {/* Header */}
        <div className="px-7 pt-7 pb-5 border-b border-[var(--border-subtle)]">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-lg bg-[var(--status-amber-bg)] border border-[color-mix(in_srgb,var(--status-amber)_25%,transparent)] flex items-center justify-center shrink-0">
              <KeyRound size={20} className="text-[var(--status-amber)]" />
            </div>
            <div className="flex-1">
              <h2 className="text-base font-semibold text-[var(--text-primary)] leading-snug">
                App Password Required
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
                The saved credential for <strong className="text-[var(--text-primary)]">{site.name || site.url}</strong> was removed from the OS keychain (this happens after reinstalling the app). Re-enter your WordPress Application Password to restore access.
              </p>
            </div>
            <button
              onClick={handleDismiss}
              className="shrink-0 w-8 h-8 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              title="Dismiss — you can re-enter the password later"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-7 py-6 flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-[var(--text-secondary)] uppercase tracking-wide">
                Application Password
              </label>
              <span className="text-xs text-[var(--text-muted)]">
                {site.username} · {site.url}
              </span>
            </div>
            <div className="relative">
              <input
                type={showPass ? "text" : "password"}
                value={appPassword}
                onChange={(e) => { setAppPassword(e.target.value); setError(""); }}
                onKeyDown={(e) => { if (e.key === "Enter") handleSubmit(); }}
                placeholder="xxxx xxxx xxxx xxxx xxxx xxxx"
                autoFocus
                className="w-full h-11 px-4 pr-10 rounded-md font-mono bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] focus:ring-1 focus:ring-[var(--text-primary)] transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                tabIndex={-1}
              >
                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {error && (
              <div className="flex items-start gap-2 text-sm text-[var(--status-red)] mt-1">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2.5 text-sm text-[var(--text-muted)] bg-[var(--bg-secondary)] rounded-lg px-4 py-3">
            <p className="font-medium text-[var(--text-secondary)]">How to get an Application Password:</p>
            <ol className="list-decimal list-inside flex flex-col gap-1">
              <li>Go to <strong className="text-[var(--text-primary)]">WordPress Admin → Users → Profile</strong></li>
              <li>Scroll to <strong className="text-[var(--text-primary)]">Application Passwords</strong></li>
              <li>Create a new one named <code className="font-mono text-xs bg-[var(--bg-tertiary)] px-1.5 py-0.5 rounded">SNN WP Manager</code></li>
              <li>Copy the 24-character password and paste it above</li>
            </ol>
          </div>
        </div>

        {/* Footer */}
        <div className="px-7 pb-7 flex flex-col gap-3">
          {done ? (
            <div className="flex items-center gap-2 text-[var(--status-green)] text-sm font-medium">
              <CheckCircle size={16} />
              Connected! Reloading data…
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <Button
                  variant="primary"
                  size="md"
                  onClick={handleSubmit}
                  loading={verifying}
                  disabled={!appPassword || verifying}
                  className="flex-1"
                >
                  {verifying ? "Verifying…" : "Restore Access"}
                </Button>
                <Button variant="outline" size="md" onClick={handleDismiss} disabled={verifying}>
                  Dismiss
                </Button>
              </div>
              <div className="border-t border-[var(--border-subtle)] pt-3">
                {!confirmDelete ? (
                  <button
                    onClick={() => setConfirmDelete(true)}
                    className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--status-red)] transition-colors"
                  >
                    <Trash2 size={12} />
                    Remove this site from the app
                  </button>
                ) : (
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-[var(--status-red)] flex-1">Remove <strong>{site.name || site.url}</strong> and all its data?</span>
                    <button onClick={() => setConfirmDelete(false)} className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">Cancel</button>
                    <button onClick={handleRemoveSite} className="text-xs font-medium text-[var(--status-red)] hover:underline transition-colors">Yes, remove</button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
