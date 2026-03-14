import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { auth } from "../../api/client";
import { useSessionStore } from "../../store/session";

export function SplashScreen() {
  const navigate = useNavigate();
  const { setFirstRun, setLocked, setInitializing } = useSessionStore();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;

    async function initialize() {
      try {
        const [firstRun, locked] = await Promise.all([
          auth.isFirstRun(),
          auth.checkLocked(),
        ]);
        setFirstRun(firstRun);
        setLocked(locked);

        timer = setTimeout(() => {
          setInitializing(false);
          if (firstRun) {
            navigate("/onboarding/welcome");
          } else {
            navigate("/lock");
          }
        }, 1800);
      } catch {
        timer = setTimeout(() => {
          setInitializing(false);
          navigate("/lock");
        }, 1800);
      }
    }

    initialize();
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      className="flex flex-col items-center justify-center h-screen w-screen relative overflow-hidden select-none"
      style={{ background: "linear-gradient(135deg, #0a0a0a 0%, #111111 50%, #0f0f0f 100%)" }}
    >
      {/* Logo */}
      <div
        style={{
          animation: "scaleIn 400ms ease-out forwards",
        }}
        className="flex flex-col items-center gap-5"
      >
        {/* App Icon */}
        <div className="w-20 h-20 bg-white rounded-2xl flex items-center justify-center shadow-2xl">
          <svg width="44" height="44" viewBox="0 0 44 44" fill="none">
            <rect x="4" y="4" width="16" height="16" rx="3" fill="#0a0a0a" />
            <rect x="24" y="4" width="16" height="16" rx="3" fill="#0a0a0a" />
            <rect x="4" y="24" width="16" height="16" rx="3" fill="#0a0a0a" />
            <rect x="24" y="24" width="8" height="8" rx="2" fill="#0a0a0a" />
            <rect x="36" y="24" width="4" height="16" rx="1" fill="#0a0a0a" />
            <rect x="24" y="36" width="12" height="4" rx="1" fill="#0a0a0a" />
          </svg>
        </div>

        <div className="text-center">
          <h1 className="text-2xl font-semibold text-white tracking-tight">SNN WordPress Manager</h1>
          <p className="text-sm text-white/40 mt-1">Professional WordPress site management</p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="absolute bottom-8 left-0 right-0 px-12">
        <div className="h-[2px] bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-white/60 rounded-full"
            style={{
              animation: "progressFill 1.4s ease-in-out forwards",
            }}
          />
        </div>
      </div>

      {/* Version */}
      <div className="absolute bottom-5 right-6 text-xs text-white/20">v1.0.0</div>
    </div>
  );
}
