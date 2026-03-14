import { useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useSessionStore } from "../store/session";
import { useUiStore } from "../store/ui";
import { auth } from "../api/client";

const ACTIVITY_EVENTS: (keyof DocumentEventMap)[] = [
  "mousemove",
  "mousedown",
  "keydown",
  "touchstart",
  "scroll",
  "click",
];

export function useAutoLock() {
  const navigate = useNavigate();
  const { isLocked, setLocked } = useSessionStore();
  const { autoLockTimeout } = useUiStore();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  const lock = useCallback(async () => {
    if (isLocked) return;
    try {
      await auth.lockApp();
    } catch {
      // Ignore error — still lock UI
    }
    setLocked(true);
    navigate("/lock", { replace: true });
  }, [isLocked, setLocked, navigate]);

  const resetTimer = useCallback(() => {
    lastActivityRef.current = Date.now();
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!autoLockTimeout || autoLockTimeout === 0) return; // "Never"
    timerRef.current = setTimeout(lock, autoLockTimeout * 60 * 1000);
  }, [autoLockTimeout, lock]);

  useEffect(() => {
    if (isLocked || !autoLockTimeout) return;

    // Register activity listeners
    ACTIVITY_EVENTS.forEach((event) =>
      document.addEventListener(event, resetTimer, { passive: true })
    );

    // Start initial timer
    resetTimer();

    // Listen for window focus to also reset timer (user came back)
    window.addEventListener("focus", resetTimer);

    return () => {
      ACTIVITY_EVENTS.forEach((event) =>
        document.removeEventListener(event, resetTimer)
      );
      window.removeEventListener("focus", resetTimer);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isLocked, autoLockTimeout, resetTimer]);

  // Detect Tauri window regain focus after system sleep/lock
  useEffect(() => {
    if (isLocked || !autoLockTimeout) return;

    let visibilityTimer: ReturnType<typeof setTimeout> | null = null;

    function handleVisibilityChange() {
      if (document.hidden) return;
      // Check if we have been idle long enough to auto-lock
      const elapsed = (Date.now() - lastActivityRef.current) / 1000 / 60; // minutes
      if (autoLockTimeout > 0 && elapsed >= autoLockTimeout) {
        lock();
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (visibilityTimer) clearTimeout(visibilityTimer);
    };
  }, [isLocked, autoLockTimeout, lock]);
}
