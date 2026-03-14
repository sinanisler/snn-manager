import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { CredentialRecoveryModal } from "../ui/CredentialRecoveryModal";

interface AppShellProps {
  title?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({ title, actions, children }: AppShellProps) {
  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg-primary)]">
      <Sidebar />
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <Topbar title={title} actions={actions} />
        <main className="flex-1 overflow-y-auto">{children}</main>
        <StatusBar />
      </div>
      {/* Credential recovery overlay — shown when OS keychain entry is missing */}
      <CredentialRecoveryModal />
    </div>
  );
}

function StatusBar() {
  return (
    <div
      className="flex items-center gap-4 px-5 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-sm text-[var(--text-muted)] shrink-0"
      style={{ height: "var(--statusbar-height)" }}
    >
      <div className="flex items-center gap-1.5">
        <div className="w-1.5 h-1.5 rounded-full bg-[var(--status-green)]" />
        <span>Connected</span>
      </div>
    </div>
  );
}
