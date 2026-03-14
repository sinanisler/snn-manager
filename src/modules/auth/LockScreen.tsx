import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { auth } from "../../api/client";
import { useSessionStore } from "../../store/session";
import { useToast } from "../../components/ui/Toast";
import { Button } from "../../components/ui/Button";
import { Lock, Eye, EyeOff, Globe } from "lucide-react";

export function LockScreen() {
  const navigate = useNavigate();
  const { setLocked } = useSessionStore();
  const { toast } = useToast();

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [shake, setShake] = useState(false);

  useEffect(() => {
    auth.getFailedAttempts().then(setAttempts).catch(() => {});
  }, []);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (!password) return;

    setLoading(true);
    setError("");

    try {
      await auth.unlockApp(password);
      setLocked(false);
      navigate("/dashboard");
    } catch {
      setError("Wrong password. Please try again.");
      setAttempts((prev) => prev + 1);
      setShake(true);
      setTimeout(() => setShake(false), 400);
      toast({ type: "error", title: "Wrong password" });
      setPassword("");
    } finally {
      setLoading(false);
    }
  }

  const getDelayWarn = () => {
    if (attempts >= 20) return "⚠ Too many attempts — rate limited to 60 seconds.";
    if (attempts >= 16) return "⚠ Rate limited to 60 seconds between attempts.";
    if (attempts >= 11) return "⚠ Rate limited to 30 seconds between attempts.";
    if (attempts >= 6) return "⚠ Rate limited to 10 seconds between attempts.";
    if (attempts >= 4) return "⚠ Rate limited to 2 seconds between attempts.";
    return null;
  };

  return (
    <div
      className="flex items-center justify-center h-screen w-screen"
      style={{ background: "var(--bg-primary)" }}
    >
      <div
        className="w-full max-w-sm px-8 py-10 flex flex-col items-center gap-6"
        style={{ animation: shake ? "shake 200ms ease" : undefined }}
      >
        {/* Icon */}
        <div className="w-16 h-16 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-2xl flex items-center justify-center">
          <Lock size={28} className="text-[var(--text-primary)]" />
        </div>

        <div className="text-center">
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            SNN WordPress Manager
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Enter your master password to unlock
          </p>
        </div>

        <form onSubmit={handleUnlock} className="w-full flex flex-col gap-4">
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Master password"
              autoFocus
              className={`w-full h-12 px-4 pr-11 rounded-lg text-base font-mono bg-[var(--bg-tertiary)] border text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none transition-all ${
                error
                  ? "border-[var(--status-red)] focus:border-[var(--status-red)] focus:ring-1 focus:ring-[var(--status-red)]"
                  : "border-[var(--border-default)] focus:border-[var(--text-primary)] focus:ring-1 focus:ring-[var(--text-primary)]"
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          {error && (
            <p className="text-sm text-[var(--status-red)] text-center">{error}</p>
          )}

          {getDelayWarn() && (
            <p className="text-sm text-[var(--status-amber)] text-center bg-[var(--status-amber-bg)] px-3 py-2 rounded-md">
              {getDelayWarn()}
            </p>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={loading}
            className="w-full"
          >
            {loading ? "Unlocking..." : "Unlock"}
          </Button>
        </form>

        <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
          <Globe size={14} />
          <span>All data is encrypted on your device</span>
        </div>
      </div>
    </div>
  );
}
