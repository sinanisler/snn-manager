import { useUiStore } from "../../store/ui";
import { useSessionStore } from "../../store/session";
import { useSiteStore } from "../../store/sites";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { useToast } from "../../components/ui/Toast";
import { auth } from "../../api/client";
import { useNavigate } from "react-router-dom";
import { Moon, Sun, Monitor, Lock, Trash2 } from "lucide-react";

export function AppSettingsScreen() {
  const { theme, setTheme, autoLockTimeout, setAutoLockTimeout, setOnboardingComplete } = useUiStore();
  const { setLocked } = useSessionStore();
  const { clearSites } = useSiteStore();
  const { toast } = useToast();
  const navigate = useNavigate();

  async function handleLockNow() {
    await auth.lockApp();
    setLocked(true);
    navigate("/lock", { replace: true });
  }

  async function handleResetApp() {
    if (!confirm("This will remove all saved sites and reset the app. Are you sure?")) return;
    clearSites();
    setOnboardingComplete(false);
    toast({ type: "success", title: "App reset. Please restart." });
    navigate("/", { replace: true });
  }

  const timeoutOptions: { label: string; value: number }[] = [
    { label: "1 minute", value: 1 },
    { label: "5 minutes", value: 5 },
    { label: "10 minutes", value: 10 },
    { label: "30 minutes", value: 30 },
    { label: "1 hour", value: 60 },
    { label: "Never", value: 0 },
  ];

  return (
    <AppShell title="App Settings">
      <div className="max-w-xl mx-auto p-8 space-y-10">
        {/* Appearance */}
        <section>
          <h2 className="text-base font-semibold text-[var(--text-primary)] mb-5 pb-2 border-b border-[var(--border-subtle)]">Appearance</h2>
          <div className="space-y-3">
            <p className="text-sm text-[var(--text-muted)] mb-3">Theme</p>
            <div className="flex gap-2">
              {(["dark", "light", "system"] as const).map((t) => {
                const Icon = t === "dark" ? Moon : t === "light" ? Sun : Monitor;
                return (
                  <button
                    key={t}
                    onClick={() => setTheme(t)}
                    className={`flex items-center gap-2 px-4 py-3 rounded-lg border text-base transition-colors ${
                      theme === t
                        ? "border-[var(--text-primary)] bg-[var(--bg-tertiary)] text-[var(--text-primary)]"
                        : "border-[var(--border-default)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Icon size={16} />
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Security */}
        <section>
          <h2 className="text-base font-semibold text-[var(--text-primary)] mb-5 pb-2 border-b border-[var(--border-subtle)]">Security</h2>
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-base text-[var(--text-primary)]">Auto-lock timeout</p>
                <p className="text-sm text-[var(--text-muted)] mt-1">Lock the app after a period of inactivity</p>
              </div>
              <select
                value={autoLockTimeout}
                onChange={(e) => setAutoLockTimeout(Number(e.target.value))}
                className="h-11 px-4 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--text-primary)]"
              >
                {timeoutOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-base text-[var(--text-primary)]">Lock now</p>
                <p className="text-sm text-[var(--text-muted)] mt-1">Lock the app immediately</p>
              </div>
              <Button variant="outline" size="sm" icon={<Lock size={14} />} onClick={handleLockNow}>
                Lock
              </Button>
            </div>
          </div>
        </section>

        {/* Keyboard shortcuts */}
        <section>
          <h2 className="text-base font-semibold text-[var(--text-primary)] mb-5 pb-2 border-b border-[var(--border-subtle)]">Keyboard Shortcuts</h2>
          <div className="space-y-3">
            {[
              ["Lock app", "Ctrl+L"],
              ["Command palette", "Ctrl+K"],
              ["Save in editor", "Ctrl+S"],
            ].map(([action, shortcut]) => (
              <div key={action} className="flex items-center justify-between py-2.5">
                <span className="text-base text-[var(--text-secondary)]">{action}</span>
                <kbd className="px-2.5 py-1 rounded text-sm bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-muted)] font-mono">
                  {shortcut}
                </kbd>
              </div>
            ))}
          </div>
        </section>

        {/* About */}
        <section>
          <h2 className="text-base font-semibold text-[var(--text-primary)] mb-5 pb-2 border-b border-[var(--border-subtle)]">About</h2>
          <div className="space-y-3 text-base">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">App</span>
              <span className="text-[var(--text-secondary)]">SNN WordPress Manager</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Version</span>
              <span className="text-[var(--text-secondary)]">1.0.0</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Built with</span>
              <span className="text-[var(--text-secondary)]">Tauri v2 + React 19</span>
            </div>
          </div>
        </section>

        {/* Danger zone */}
        <section>
          <h2 className="text-base font-semibold text-[var(--status-red)] mb-5 pb-2 border-b border-[var(--border-subtle)]">Danger Zone</h2>
          <div className="rounded-lg border border-[var(--status-red)]/30 p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-base font-medium text-[var(--text-primary)]">Reset application</p>
                <p className="text-sm text-[var(--text-muted)] mt-1">
                  Remove all sites and reset preferences. This cannot be undone.
                </p>
              </div>
              <Button variant="danger" size="sm" icon={<Trash2 size={14} />} onClick={handleResetApp}>
                Reset
              </Button>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
