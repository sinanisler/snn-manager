import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { useSiteStore } from "../../store/sites";
import { useUiStore } from "../../store/ui";

interface TopbarProps {
  title?: string;
  actions?: React.ReactNode;
}

export function Topbar({ title, actions }: TopbarProps) {
  const navigate = useNavigate();
  const activeSite = useSiteStore((s) => s.sites.find((site) => site.id === s.activeSiteId));
  const { agentPanelOpen, setAgentPanelOpen } = useUiStore();

  return (
    <header
      className="flex items-center justify-between px-6 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] shrink-0"
      style={{ height: "var(--topbar-height)" }}
    >
      <div className="flex items-center gap-3 min-w-0">
        {title && (
          <h1 className="text-base font-semibold text-[var(--text-primary)] truncate">{title}</h1>
        )}
        {!title && activeSite && (
          <span className="text-base text-[var(--text-muted)] truncate">
            {activeSite.name || activeSite.url}
          </span>
        )}
      </div>
      <div className="flex items-center gap-3">
        {actions}
        <button
          onClick={() => navigate("/search")}
          className="flex items-center gap-2 px-3 h-9 rounded-md bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)] transition-all text-sm"
          title="Search (Ctrl+K)"
        >
          <Search size={14} />
          <span className="hidden sm:block">Search...</span>
          <kbd className="hidden sm:block text-xs bg-[var(--bg-elevated)] px-1.5 py-0.5 rounded font-mono">
            Ctrl+K
          </kbd>
        </button>
        {/* SNN Agent button */}
        <button
          onClick={() => setAgentPanelOpen(!agentPanelOpen)}
          className={`
            relative p-2 rounded-md transition-all duration-200 font-bold text-lg leading-none select-none
            ${agentPanelOpen
              ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
              : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            }
          `}
          aria-label="SNN Agent"
          title="SNN Agent"
          style={{ width: 34, height: 34, display: "flex", alignItems: "center", justifyContent: "center" }}
        >
          <span
            style={{
              background: agentPanelOpen
                ? "linear-gradient(135deg, #60a5fa 0%, #ffffff 100%)"
                : "linear-gradient(135deg, #60a5fa 0%, #ffffff 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
              fontSize: 18,
              lineHeight: 1,
              fontWeight: 700,
            }}
          >
            ✦
          </span>
        </button>
      </div>
    </header>
  );
}
