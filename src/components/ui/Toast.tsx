import React, { createContext, useContext, useState } from "react";
import { cn } from "../../lib/utils";
import { X, CheckCircle, AlertCircle, AlertTriangle, Info } from "lucide-react";

type ToastType = "success" | "error" | "warning" | "info";

interface Toast {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  duration?: number;
}

interface ToastContextValue {
  toasts: Toast[];
  toast: (toast: Omit<Toast, "id">) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = (t: Omit<Toast, "id">) => {
    const id = Math.random().toString(36).slice(2);
    const newToast: Toast = { ...t, id, duration: t.duration ?? (t.type === "error" ? 5000 : t.type === "warning" ? 0 : 3000) };
    setToasts((prev) => [...prev, newToast]);

    if (newToast.duration && newToast.duration > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((toast) => toast.id !== id));
      }, newToast.duration);
    }
  };

  const dismiss = (id: string) => setToasts((prev) => prev.filter((t) => t.id !== id));

  return (
    <ToastContext.Provider value={{ toasts, toast, dismiss }}>
      {children}
      <ToastContainer toasts={toasts} dismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}

const iconMap: Record<ToastType, React.ReactNode> = {
  success: <CheckCircle size={16} className="text-[var(--status-green)]" />,
  error: <AlertCircle size={16} className="text-[var(--status-red)]" />,
  warning: <AlertTriangle size={16} className="text-[var(--status-amber)]" />,
  info: <Info size={16} className="text-[var(--status-blue)]" />,
};

function ToastContainer({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: string) => void }) {
  return (
    <div className="fixed bottom-8 right-6 z-50 flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          style={{ animation: "slideUp 200ms ease-out" }}
          className={cn(
            "pointer-events-auto flex items-start gap-3 min-w-[320px] max-w-[420px]",
            "bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-lg px-4 py-3 shadow-xl"
          )}
        >
          <div className="mt-0.5 shrink-0">{iconMap[t.type]}</div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-[var(--text-primary)]">{t.title}</p>
            {t.description && (
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">{t.description}</p>
            )}
            {t.action && (
              <button
                onClick={t.action.onClick}
                className="text-xs text-[var(--accent)] hover:underline mt-1"
              >
                {t.action.label}
              </button>
            )}
          </div>
          <button
            onClick={() => dismiss(t.id)}
            className="shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)] mt-0.5"
            aria-label="Dismiss"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
