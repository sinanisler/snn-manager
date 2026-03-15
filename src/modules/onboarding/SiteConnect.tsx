import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { useSiteStore } from "../../store/sites";
import { useUiStore } from "../../store/ui";
import { keychain, testSiteConnection, verifyCredentialsDirect } from "../../api/client";
import { normalizeUrl, parseWpError } from "../../lib/utils";
import { debugLog } from "../../lib/debug";
import type { WPSite, SiteCapabilities, WPPostType } from "../../types/wordpress";
import {
  Globe,
  CheckCircle,
  AlertCircle,
  Eye,
  EyeOff,
  ExternalLink,
  ArrowLeft,
} from "lucide-react";
import { v4 as uuidv4 } from "uuid";

// ── Site URL Screen ────────────────────────────────────────────────────────────
export function SiteUrlScreen() {
  const navigate = useNavigate();
  const { sites } = useSiteStore();
  const hasSites = sites.length > 0;
  const [url, setUrl] = useState("");
  const [nickname, setNickname] = useState("");
  const [username, setUsername] = useState("");
  const [testing, setTesting] = useState(false);
  const [urlStatus, setUrlStatus] = useState<"idle" | "ok" | "error">("idle");
  const [urlError, setUrlError] = useState("");
  const [restData, setRestData] = useState<Record<string, unknown> | null>(null);

  async function handleTestUrl() {
    if (!url) return;
    const normalized = normalizeUrl(url);
    setUrl(normalized);
    setTesting(true);
    setUrlStatus("idle");
    setUrlError("");

    const result = await testSiteConnection(normalized);
    setTesting(false);

    if (result.success) {
      setUrlStatus("ok");
      setRestData(result.data as Record<string, unknown>);
      const name = (result.data as Record<string, unknown>)?.name as string;
      if (name && !nickname) setNickname(name);
    } else {
      setUrlStatus("error");
      setUrlError(parseWpError(result.error));
    }
  }

  function handleContinue() {
    if (!url || !username || urlStatus !== "ok") return;
    // Store in session storage for next screen
    sessionStorage.setItem(
      "onboarding_site",
      JSON.stringify({ url: normalizeUrl(url), username, nickname, restData })
    );
    navigate("/onboarding/app-password");
  }

  return (
    <div className="flex items-center justify-center h-screen bg-[var(--bg-primary)]">
      <div className="w-full max-w-md px-8 py-10 flex flex-col gap-6">
        {/* Back / Cancel row */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-1.5 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
          >
            <ArrowLeft size={15} /> Back
          </button>
          {hasSites && (
            <button
              onClick={() => navigate("/dashboard")}
              className="text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              Cancel
            </button>
          )}
        </div>

        <div className="text-center">
          <div className="w-12 h-12 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl flex items-center justify-center mx-auto mb-3">
            <Globe size={20} className="text-[var(--text-primary)]" />
          </div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Connect your WordPress site</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">Enter your site URL and WordPress username</p>
        </div>

        <div className="flex flex-col gap-4">
          {/* URL field */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[var(--text-secondary)] uppercase tracking-wide">Site URL</label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type="url"
                  value={url}
                  onChange={(e) => { setUrl(e.target.value); setUrlStatus("idle"); }}
                  onKeyDown={(e) => e.key === "Enter" && handleTestUrl()}
                  placeholder="https://yoursite.com"
                  className={`w-full h-11 px-4 pr-10 rounded-md text-base bg-[var(--bg-tertiary)] border text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-1 transition-all ${
                    urlStatus === "ok"
                      ? "border-[var(--status-green)] focus:border-[var(--status-green)] focus:ring-[var(--status-green)]"
                      : urlStatus === "error"
                      ? "border-[var(--status-red)] focus:border-[var(--status-red)] focus:ring-[var(--status-red)]"
                      : "border-[var(--border-default)] focus:border-[var(--text-primary)] focus:ring-[var(--text-primary)]"
                  }`}
                />
                {urlStatus === "ok" && (
                  <CheckCircle size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--status-green)]" />
                )}
                {urlStatus === "error" && (
                  <AlertCircle size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--status-red)]" />
                )}
              </div>
              <Button onClick={handleTestUrl} loading={testing} disabled={!url} variant="outline" size="md">
                {testing ? "" : "Test"}
              </Button>
            </div>
            {urlStatus === "ok" && (
              <p className="text-sm text-[var(--status-green)] flex items-center gap-1">
                <CheckCircle size={13} /> WordPress site detected
                {restData?.name ? ` — "${restData.name as string}"` : null}
              </p>
            )}
            {urlError && <p className="text-sm text-[var(--status-red)]">{urlError}</p>}
          </div>

          {/* Nickname */}
          <Input
            label="Site nickname (optional)"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="My Blog"
            hint="Displayed in the sidebar instead of the full URL"
          />

          {/* Username */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[var(--text-secondary)] uppercase tracking-wide">
              WordPress username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="w-full h-11 px-4 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] focus:ring-1 focus:ring-[var(--text-primary)]"
            />
            <p className="text-sm text-[var(--text-muted)]">
              Your WordPress login username (not your email address). Found at Users → Profile.
            </p>
          </div>
        </div>

        <Button
          variant="primary"
          size="lg"
          onClick={handleContinue}
          disabled={!url || !username || urlStatus !== "ok"}
          className="w-full"
        >
          Continue →
        </Button>
      </div>
    </div>
  );
}

// ── App Password Guide Screen ─────────────────────────────────────────────────
export function AppPasswordScreen() {
  const navigate = useNavigate();
  const { addSite, setActiveSite, setCapabilities } = useSiteStore();

  const siteData = JSON.parse(sessionStorage.getItem("onboarding_site") || "{}");
  const { url = "", username = "", nickname = "", restData } = siteData as {
    url: string;
    username: string;
    nickname: string;
    restData: Record<string, unknown>;
  };

  const [appPassword, setAppPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState("");

  const steps = [
    <>In your WordPress admin, go to <strong>Users → Profile</strong></>,
    <>Scroll down to the <strong>Application Passwords</strong> section</>,
    <>Enter a name: type <code className="font-mono text-xs bg-[var(--bg-tertiary)] px-1.5 py-0.5 rounded">SNN WP Manager</code></>,
    <>Click <strong>Add New Application Password</strong></>,
    <>Copy the <strong>24-character password</strong> that appears</>,
  ];

  async function handleVerify() {
    if (!appPassword || !url || !username) return;
    setVerifying(true);
    setError("");

    const siteId = uuidv4();

    try {
      // Step 1: Verify credentials directly (no keychain read/write yet).
      // This avoids the Windows Credential Manager timing issue where a freshly
      // stored credential is not immediately readable by get_credential().
      debugLog.info(`[Onboarding] Verifying credentials for ${url} (user: ${username})`);
      const result = await verifyCredentialsDirect(url, username, appPassword);

      if (!result.success) {
        debugLog.error(`[Onboarding] Credential verification failed: ${result.error}`);
        setError(result.error || "Verification failed");
        setVerifying(false);
        return;
      }

      debugLog.info("[Onboarding] Credentials verified OK — storing in OS keychain...");

      // Step 2: Store credential in OS keychain only after successful verification.
      await keychain.store(siteId, appPassword.replace(/\s/g, ""));

      debugLog.info(`[Onboarding] Credential stored in keychain under siteId: ${siteId}`);

      // Process capabilities
      const namespaces: string[] = (restData?.namespaces as string[]) || [];
      const hasWooCommerce = namespaces.includes("wc/v3");
      const customPostTypes: WPPostType[] = [];

      const caps: SiteCapabilities = {
        hasWooCommerce,
        customPostTypes,
        customTaxonomies: [],
        namespaces,
      };

      // Create site record
      const site: WPSite = {
        id: siteId,
        url,
        name: nickname || (restData?.name as string) || url,
        username,
        restBase: "/wp-json",
        capabilities: {},
        wooEnabled: hasWooCommerce,
        createdAt: Date.now(),
        lastSeen: Date.now(),
      };

      addSite(site);
      setActiveSite(siteId);
      setCapabilities(siteId, caps);

      debugLog.info(`[Onboarding] Site added: ${site.name} — WooCommerce: ${hasWooCommerce}`);
      navigate("/onboarding/verify", { state: { siteId, userData: result.data } });
    } catch (err) {
      debugLog.error(`[Onboarding] Unexpected error: ${parseWpError(err)}`);
      setError(parseWpError(err));
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="flex items-center justify-center h-screen bg-[var(--bg-primary)]">
      <div className="w-full max-w-lg px-8 py-10 flex flex-col gap-6">
        {/* Back row */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate("/onboarding/url")}
            className="flex items-center gap-1.5 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
          >
            <ArrowLeft size={15} /> Back — fix URL or username
          </button>
        </div>

        <div className="text-center">
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            Generate an Application Password
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Follow these steps in your WordPress admin
          </p>
        </div>

        {/* Steps */}
        <ol className="flex flex-col gap-3">
          {steps.map((step, i) => (
            <li key={i} className="flex items-start gap-3">
              <div className="w-6 h-6 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-full flex items-center justify-center shrink-0 text-xs font-semibold text-[var(--text-primary)] mt-0.5">
                {i + 1}
              </div>
              <p className="text-sm text-[var(--text-secondary)] pt-0.5">{step}</p>
            </li>
          ))}
        </ol>

        {/* Open in browser */}
        {url && (
          <a
            href={`${url}/wp-admin/profile.php`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-sm text-[var(--text-primary)] hover:underline"
          >
            <ExternalLink size={14} />
            Open my WordPress profile in browser
          </a>
        )}

        {/* App Password input */}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-[var(--text-secondary)] uppercase tracking-wide">
            Application Password
          </label>
          <div className="relative">
            <input
              type={showPass ? "text" : "password"}
              value={appPassword}
              onChange={(e) => setAppPassword(e.target.value)}
              placeholder="xxxx xxxx xxxx xxxx xxxx xxxx"
              className="w-full h-11 px-4 pr-10 rounded-md text-base font-mono bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] focus:ring-1 focus:ring-[var(--text-primary)]"
            />
            <button
              type="button"
              onClick={() => setShowPass(!showPass)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          <p className="text-sm text-[var(--text-muted)]">
            24 characters — WordPress may include spaces, that's fine
          </p>
          {error && (
            <p className="text-sm text-[var(--status-red)] flex items-center gap-1">
              <AlertCircle size={13} />
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Button
            variant="primary"
            size="lg"
            onClick={handleVerify}
            loading={verifying}
            disabled={!appPassword || appPassword.replace(/\s/g, "").length < 20}
            className="w-full"
          >
            {verifying ? "Connecting..." : "Connect site →"}
          </Button>
          <button
            onClick={() => navigate("/onboarding/url")}
            className="text-sm text-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors py-1"
          >
            ← Wrong username or URL? Go back and fix it
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Connection Verification Screen ────────────────────────────────────────────
export function ConnectionVerifyScreen() {
  const navigate = useNavigate();
  const { activeSiteId, sites } = useSiteStore();
  const activeSite = sites.find((s) => s.id === activeSiteId);
  const { setOnboardingComplete } = useUiStore();

  return (
    <div className="flex items-center justify-center h-screen bg-[var(--bg-primary)]">
      <div className="w-full max-w-sm px-8 py-10 flex flex-col items-center gap-6">
        {/* Success animation */}
        <div className="w-20 h-20 bg-[var(--status-green-bg)] border border-[var(--status-green)] border-opacity-20 rounded-full flex items-center justify-center">
          <CheckCircle size={40} className="text-[var(--status-green)]" style={{ animation: "scaleIn 400ms ease-out" }} />
        </div>

        <div className="text-center">
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Connected!</h1>
          {activeSite && (
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              <strong className="text-[var(--text-primary)]">{activeSite.name}</strong>{" "}
              <span className="text-[var(--text-muted)]">— {new URL(activeSite.url).hostname}</span>
            </p>
          )}
        </div>

        {/* Features detected */}
        <div className="w-full flex flex-col gap-2">
          {[
            "Posts & pages",
            "Media library",
            "User management",
            activeSite?.wooEnabled ? "WooCommerce detected" : null,
          ]
            .filter(Boolean)
            .map((f, i) => (
              <div key={i} className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                <CheckCircle size={14} className="text-[var(--status-green)]" />
                {f}
              </div>
            ))}
        </div>

        <Button
          variant="primary"
          size="lg"
          className="w-full"
          onClick={() => {
            setOnboardingComplete(true);
            navigate("/dashboard");
          }}
        >
          Enter dashboard →
        </Button>
      </div>
    </div>
  );
}
