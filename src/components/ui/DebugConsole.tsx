import { useState, useEffect, useRef, useCallback } from "react";
import { Terminal, X, Copy, Trash2, Check, Activity } from "lucide-react";
import { debugLog, type LogEntry, type LogLevel } from "../../lib/debug";
import { diagnoseCredentials } from "../../api/client";

const LEVEL_COLORS: Record<string, string> = {
  info:  "text-[var(--text-secondary)]",
  debug: "text-[var(--status-blue)]",
  warn:  "text-[var(--status-amber)]",
  error: "text-[var(--status-red)]",
};

const LEVEL_PREFIX: Record<string, string> = {
  info:  "INFO ",
  debug: "DBG  ",
  warn:  "WARN ",
  error: "ERR  ",
};

function fmt(d: Date) {
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  const ms = String(d.getMilliseconds()).padStart(3, "0");
  return `${hh}:${mm}:${ss}.${ms}`;
}

export function DebugConsole() {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<LogEntry[]>(() => debugLog.getEntries());
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState<LogLevel | "all">("all");
  const [diagLoading, setDiagLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // React to new log entries
  useEffect(() => {
    return debugLog.subscribe(() => {
      setEntries([...debugLog.getEntries()]);
    });
  }, []);

  // Auto-scroll to bottom when new entries arrive while open
  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [entries, open]);

  const handleCopy = useCallback(() => {
    const text = debugLog
      .getEntries()
      .map((e) => `[${fmt(e.timestamp)}] ${LEVEL_PREFIX[e.level]}${e.message}`)
      .join("\n");
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  }, []);

  const handleClear = useCallback(() => {
    debugLog.clear();
  }, []);

  const handleDiag = useCallback(async () => {
    setDiagLoading(true);
    await diagnoseCredentials();
    setDiagLoading(false);
    if (!open) setOpen(true);
  }, [open]);

  const errorCount = entries.filter((e) => e.level === "error").length;
  const warnCount = entries.filter((e) => e.level === "warn").length;

  const FILTER_TABS: Array<{ key: LogLevel | "all"; label: string }> = [
    { key: "all", label: "All" },
    { key: "error", label: `ERR${errorCount > 0 ? ` (${errorCount})` : ""}` },
    { key: "warn", label: `WARN${warnCount > 0 ? ` (${warnCount})` : ""}` },
    { key: "debug", label: "DBG" },
    { key: "info", label: "INFO" },
  ];

  const visibleEntries = filter === "all" ? entries : entries.filter((e) => e.level === filter);

  return (
    <>
      {/* Toggle button — fixed bottom-right */}
      <button
        onClick={() => setOpen((v) => !v)}
        title="Toggle debug console"
        className={`fixed bottom-3 right-3 z-50 flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-mono font-semibold border transition-all select-none ${
          open
            ? "bg-[var(--bg-elevated)] border-[var(--border-default)] text-[var(--text-primary)]"
            : "bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-secondary)] hover:border-[var(--border-default)]"
        }`}
        style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.3)" }}
      >
        <Terminal size={12} />
        <span>debug</span>
        {!open && errorCount > 0 && (
          <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--status-red)] text-white text-[10px] flex items-center justify-center font-bold leading-none">
            {errorCount > 99 ? "99+" : errorCount}
          </span>
        )}
        {!open && errorCount === 0 && entries.length > 0 && (
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              warnCount > 0 ? "bg-[var(--status-amber)]" : "bg-[var(--status-green)]"
            }`}
          />
        )}
      </button>

      {/* Console panel */}
      {open && (
        <div
          className="fixed bottom-10 right-3 z-50 flex flex-col"
          style={{
            width: "min(740px, calc(100vw - 24px))",
            height: "min(400px, calc(100vh - 60px))",
            boxShadow: "0 4px 24px rgba(0,0,0,0.5)",
          }}
        >
          {/* Header bar */}
          <div className="flex items-center justify-between px-3 py-1.5 bg-[var(--bg-elevated)] border border-b-0 border-[var(--border-default)] rounded-t-lg shrink-0">
            <div className="flex items-center gap-2 text-xs font-mono text-[var(--text-secondary)]">
              <Terminal size={12} />
              <span className="text-[var(--text-primary)] font-semibold">Debug Console</span>
              <span className="text-[var(--text-muted)]">— {entries.length} entries</span>
            </div>
            <div className="flex items-center gap-1">
              {/* Diagnose button */}
              <button
                onClick={handleDiag}
                disabled={diagLoading}
                title="Dump credential/lock diagnostics to log"
                className="flex items-center gap-1 px-2 py-0.5 rounded text-xs text-[var(--text-muted)] hover:text-[var(--status-blue)] hover:bg-[var(--bg-hover)] transition-colors disabled:opacity-50"
              >
                <Activity size={11} />
                <span>{diagLoading ? "…" : "Diag"}</span>
              </button>
              {/* Copy all */}
              <button
                onClick={handleCopy}
                title="Copy all logs"
                className="flex items-center gap-1 px-2 py-0.5 rounded text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                {copied ? <Check size={11} className="text-[var(--status-green)]" /> : <Copy size={11} />}
                <span>{copied ? "Copied!" : "Copy"}</span>
              </button>
              {/* Clear */}
              <button
                onClick={handleClear}
                title="Clear logs"
                className="flex items-center gap-1 px-2 py-0.5 rounded text-xs text-[var(--text-muted)] hover:text-[var(--status-red)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <Trash2 size={11} />
                <span>Clear</span>
              </button>
              {/* Close */}
              <button
                onClick={() => setOpen(false)}
                title="Close"
                className="flex items-center px-1.5 py-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {/* Filter tabs */}
          <div className="flex items-center gap-0.5 px-2 py-1 bg-[var(--bg-secondary)] border-x border-[var(--border-default)] shrink-0">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setFilter(tab.key)}
                className={`px-2 py-0.5 rounded text-xs font-mono transition-colors ${
                  filter === tab.key
                    ? tab.key === "error"
                      ? "bg-[var(--status-red-bg)] text-[var(--status-red)] font-semibold"
                      : tab.key === "warn"
                      ? "bg-[var(--status-amber-bg)] text-[var(--status-amber)] font-semibold"
                      : "bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold"
                    : tab.key === "error" && errorCount > 0
                    ? "text-[var(--status-red)] hover:bg-[var(--bg-hover)]"
                    : tab.key === "warn" && warnCount > 0
                    ? "text-[var(--status-amber)] hover:bg-[var(--bg-hover)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
            <span className="ml-auto text-[10px] text-[var(--text-muted)] font-mono pr-1">
              {visibleEntries.length}/{entries.length}
            </span>
          </div>

          {/* Log entries */}
          <div className="flex-1 overflow-y-auto bg-[var(--bg-primary)] border border-[var(--border-default)] rounded-b-lg font-mono text-xs leading-5 px-1">
            {visibleEntries.length === 0 ? (
              <p className="text-[var(--text-muted)] px-2 py-3">
                {entries.length === 0 ? "No log entries yet." : `No ${filter} entries.`}
              </p>
            ) : (
              visibleEntries.map((entry) => (
                <div
                  key={entry.id}
                  className={`flex gap-2 px-2 py-0.5 hover:bg-[var(--bg-secondary)] border-b border-[var(--border-subtle)] ${LEVEL_COLORS[entry.level]}`}
                >
                  <span className="text-[var(--text-muted)] shrink-0 select-none">
                    {fmt(entry.timestamp)}
                  </span>
                  <span className={`shrink-0 font-semibold select-none ${LEVEL_COLORS[entry.level]}`}>
                    {LEVEL_PREFIX[entry.level]}
                  </span>
                  <span className="whitespace-pre-wrap break-all">{entry.message}</span>
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>
        </div>
      )}
    </>
  );
}
