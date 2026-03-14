/**
 * Runtime debug logger for SNN WordPress Manager.
 * Captures log entries in memory and makes them available to the DebugConsole UI.
 * Also forwards to the native console for DevTools inspection.
 */

export type LogLevel = "info" | "warn" | "error" | "debug";

export interface LogEntry {
  id: number;
  level: LogLevel;
  message: string;
  timestamp: Date;
}

type Listener = () => void;

class DebugLogger {
  private entries: LogEntry[] = [];
  private listeners: Set<Listener> = new Set();
  private counter = 0;
  private readonly MAX_ENTRIES = 2000;

  private add(level: LogLevel, ...args: unknown[]) {
    const message = args
      .map((a) => {
        if (typeof a === "string") return a;
        try { return JSON.stringify(a, null, 2); } catch { return String(a); }
      })
      .join(" ");

    const entry: LogEntry = {
      id: ++this.counter,
      level,
      message,
      timestamp: new Date(),
    };

    this.entries.push(entry);
    if (this.entries.length > this.MAX_ENTRIES) {
      this.entries = this.entries.slice(-this.MAX_ENTRIES);
    }

    // Also output to native console
    const nativeFn = level === "error"
      ? console.error
      : level === "warn"
      ? console.warn
      : level === "debug"
      ? console.debug
      : console.log;
    nativeFn(`[SNN ${level.toUpperCase()}]`, message);

    this.notify();
  }

  info(...args: unknown[]) { this.add("info", ...args); }
  warn(...args: unknown[]) { this.add("warn", ...args); }
  error(...args: unknown[]) { this.add("error", ...args); }
  debug(...args: unknown[]) { this.add("debug", ...args); }

  getEntries(): LogEntry[] {
    return this.entries;
  }

  clear() {
    this.entries = [];
    this.notify();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }
}

export const debugLog = new DebugLogger();
