import { useNavigate } from "react-router-dom";
import { Search, Bell } from "lucide-react";
import { useSiteStore } from "../../store/sites";

interface TopbarProps {
  title?: string;
  actions?: React.ReactNode;
}

export function Topbar({ title, actions }: TopbarProps) {
  const navigate = useNavigate();
  const activeSite = useSiteStore((s) => s.sites.find((site) => site.id === s.activeSiteId));

  return (
    <header
      className="flex items-center justify-between px-5 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] shrink-0"
      style={{ height: "var(--topbar-height)" }}
    >
      <div className="flex items-center gap-3 min-w-0">
        {title && (
          <h1 className="text-sm font-medium text-[var(--text-primary)] truncate">{title}</h1>
        )}
        {!title && activeSite && (
          <span className="text-sm text-[var(--text-muted)] truncate">
            {activeSite.name || activeSite.url}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        {actions}
        <button
          onClick={() => navigate("/search")}
          className="flex items-center gap-2 px-3 h-7 rounded-md bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)] transition-all text-xs"
          title="Search (Ctrl+K)"
        >
          <Search size={12} />
          <span className="hidden sm:block">Search...</span>
          <kbd className="hidden sm:block text-[10px] bg-[var(--bg-elevated)] px-1 rounded">
            Ctrl+K
          </kbd>
        </button>
        <button
          className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors relative"
          aria-label="Notifications"
        >
          <Bell size={15} />
        </button>
      </div>
    </header>
  );
}
