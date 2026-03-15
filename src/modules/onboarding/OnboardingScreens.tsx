import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { Eye, EyeOff, Lock, Globe, Shield, CheckCircle, ArrowLeft } from "lucide-react";
import { auth } from "../../api/client";
import { useSessionStore } from "../../store/session";
import { useToast } from "../../components/ui/Toast";
import { zxcvbn, zxcvbnOptions } from "@zxcvbn-ts/core";
import * as zxcvbnCommonPackage from "@zxcvbn-ts/language-common";
import * as zxcvbnEnPackage from "@zxcvbn-ts/language-en";

// Initialize zxcvbn
zxcvbnOptions.setOptions({
  dictionary: {
    ...zxcvbnCommonPackage.dictionary,
    ...zxcvbnEnPackage.dictionary,
  },
  graphs: zxcvbnCommonPackage.adjacencyGraphs,
  useLevenshteinDistance: true,
});

// ── Welcome Screen ─────────────────────────────────────────────────────────────
export function WelcomeScreen() {
  const navigate = useNavigate();

  const benefits = [
    {
      icon: <Globe size={18} />,
      title: "No plugin required",
      desc: "Just generate one Application Password in WordPress and you're connected.",
    },
    {
      icon: <Shield size={18} />,
      title: "Stays on your device",
      desc: "All credentials are encrypted locally. We never see your passwords.",
    },
    {
      icon: <Lock size={18} />,
      title: "Every site, one window",
      desc: "Manage unlimited WordPress sites without switching browser tabs.",
    },
  ];

  return (
    <div className="flex items-center justify-center h-screen bg-[var(--bg-primary)]">
      <div className="w-full max-w-md px-8 py-10 flex flex-col gap-8">
        {/* Logo */}
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 bg-[var(--accent)] rounded-2xl flex items-center justify-center shadow-xl">
            <Globe size={28} className="text-[var(--text-inverse)]" />
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-semibold text-[var(--text-primary)]">
              Manage any WordPress site
            </h1>
            <p className="text-base text-[var(--text-secondary)] mt-2">
              One Application Password. No plugins. Full control.
            </p>
          </div>
        </div>

        {/* Benefits */}
        <div className="flex flex-col gap-4">
          {benefits.map((b, i) => (
            <div key={i} className="flex items-start gap-4">
              <div className="w-9 h-9 bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] rounded-lg flex items-center justify-center shrink-0 text-[var(--text-primary)]">
                {b.icon}
              </div>
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">{b.title}</p>
                <p className="text-sm text-[var(--text-secondary)] mt-0.5">{b.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <Button
          variant="primary"
          size="lg"
          onClick={() => navigate("/onboarding/master-password")}
          className="w-full"
        >
          Get started →
        </Button>
      </div>
    </div>
  );
}

// ── Strength Meter ─────────────────────────────────────────────────────────────
function StrengthMeter({ score }: { score: number }) {
  const labels = ["Too weak", "Fair", "Good", "Strong", "Excellent! 🎉"];
  const colors = [
    "bg-[var(--status-red)]",
    "bg-[var(--status-amber)]",
    "bg-yellow-400",
    "bg-[var(--status-green)]",
    "bg-teal-400",
  ];
  const widths = ["w-1/5", "w-2/5", "w-3/5", "w-4/5", "w-full"];

  return (
    <div className="flex flex-col gap-1">
      <div className="h-1.5 bg-[var(--bg-tertiary)] rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${colors[score]} ${widths[score]}`}
        />
      </div>
      <p className={`text-xs ${score <= 1 ? "text-[var(--status-red)]" : score === 2 ? "text-yellow-400" : "text-[var(--status-green)]"}`}>
        {labels[score]}
      </p>
    </div>
  );
}

// ── Master Password Setup Screen ───────────────────────────────────────────────
export function MasterPasswordScreen() {
  const navigate = useNavigate();
  const { setLocked, setFirstRun } = useSessionStore();
  const { toast } = useToast();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [hint, setHint] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [confirmError, setConfirmError] = useState("");
  const [strength, setStrength] = useState(0);

  useEffect(() => {
    if (password.length === 0) { setStrength(0); return; }
    const t = setTimeout(() => setStrength(zxcvbn(password).score), 300);
    return () => clearTimeout(t);
  }, [password]);
  const passwordsMatch = password === confirm && confirm.length > 0;
  const canSubmit = strength >= 2 && passwordsMatch && agreed && password.length >= 8;

  function handleConfirmBlur() {
    if (confirm && password !== confirm) {
      setConfirmError("Passwords don't match");
    } else {
      setConfirmError("");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    setLoading(true);
    try {
      await auth.setupMasterPassword(password);
      setLocked(false);
      setFirstRun(false);
      toast({ type: "success", title: "Master password created" });
      navigate("/onboarding/url");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast({ type: "error", title: "Setup failed", description: msg });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex items-center justify-center h-screen bg-[var(--bg-primary)]">
      <div className="w-full max-w-sm px-8 py-10 flex flex-col gap-6">
        {/* Back row */}
        <div>
          <button
            onClick={() => navigate("/onboarding/welcome")}
            className="flex items-center gap-1.5 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
          >
            <ArrowLeft size={15} /> Back
          </button>
        </div>

        <div className="text-center flex flex-col items-center gap-3">
          <div className="w-14 h-14 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-2xl flex items-center justify-center">
            <Lock size={24} className="text-[var(--text-primary)]" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-primary)]">Protect your workspace</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-2 leading-relaxed">
              This password encrypts all your site credentials on your device. We never store or see it — if you forget it, the data cannot be recovered.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {/* Password */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[var(--text-secondary)] uppercase tracking-wide">
              Master password
            </label>
            <div className="relative">
              <input
                type={showPass ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full h-11 px-4 pr-10 rounded-md text-base font-mono bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] focus:ring-1 focus:ring-[var(--text-primary)]"
                autoFocus
              />
              <button type="button" onClick={() => setShowPass(!showPass)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {password.length > 0 && <StrengthMeter score={strength} />}
          </div>

          {/* Confirm */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[var(--text-secondary)] uppercase tracking-wide">
              Confirm password
            </label>
            <div className="relative">
              <input
                type={showConfirm ? "text" : "password"}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                onBlur={handleConfirmBlur}
                placeholder="Repeat password"
                className={`w-full h-11 px-4 pr-10 rounded-md text-base font-mono bg-[var(--bg-tertiary)] border text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none transition-all ${
                  confirmError
                    ? "border-[var(--status-red)] focus:border-[var(--status-red)] focus:ring-1 focus:ring-[var(--status-red)]"
                    : "border-[var(--border-default)] focus:border-[var(--text-primary)] focus:ring-1 focus:ring-[var(--text-primary)]"
                }`}
              />
              <button type="button" onClick={() => setShowConfirm(!showConfirm)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {confirmError && <p className="text-sm text-[var(--status-red)]">{confirmError}</p>}
            {passwordsMatch && <p className="text-sm text-[var(--status-green)] flex items-center gap-1"><CheckCircle size={13} /> Passwords match</p>}
          </div>

          {/* Hint */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[var(--text-secondary)] uppercase tracking-wide">
              Password hint (optional)
            </label>
            <input
              type="text"
              value={hint}
              onChange={(e) => setHint(e.target.value)}
              placeholder="Shown on lock screen if you get stuck"
              className="w-full h-11 px-4 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] focus:ring-1 focus:ring-[var(--text-primary)]"
            />
          </div>

          {/* Agreement */}
          <label className="flex items-start gap-3 cursor-pointer group">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-white cursor-pointer"
            />
            <span className="text-sm text-[var(--text-secondary)] leading-relaxed">
              I understand that if I forget this password, my data cannot be recovered.
            </span>
          </label>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={loading}
            disabled={!canSubmit}
            className="w-full"
          >
            Create password →
          </Button>
        </form>
      </div>
    </div>
  );
}
