import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

export function formatRelativeTime(dateStr: string): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (seconds < 60) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return formatDate(dateStr);
}

export function formatCurrency(amount: number | string, currency = "USD"): string {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(num);
}

export function truncate(str: string, maxLen = 60): string {
  if (!str) return "";
  return str.length > maxLen ? str.slice(0, maxLen) + "…" : str;
}

export function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "");
}

export function normalizeUrl(url: string): string {
  let u = url.trim();
  if (!u.startsWith("http://") && !u.startsWith("https://")) {
    u = "https://" + u;
  }
  u = u.replace(/\/$/, "");
  return u;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function parseWpError(error: unknown): string {
  if (typeof error === "string") {
    if (error.includes("HTTPS_REQUIRED")) return "HTTPS is required for security. Your site needs an SSL certificate.";
    if (error.includes("CONNECTION_FAILED")) return "Could not reach this URL. Check the URL is correct and the site is online.";
    if (error.includes("REST_API_NOT_FOUND")) return "WordPress REST API not found. Ensure pretty permalinks are enabled in Settings → Permalinks.";
    if (error.includes("REST_API_FORBIDDEN")) return "REST API access is blocked. Check Wordfence or WP Cerber settings.";
    if (error.includes("INVALID_CREDENTIALS")) return "Wrong username or Application Password.";
    if (error.includes("APP_PASSWORDS_DISABLED")) return "Application Passwords may be disabled on this site.";
    if (error.includes("HTTP 401")) return "Wrong username or Application Password.";
    if (error.includes("HTTP 403")) return "Access forbidden. Check your user role and API settings.";
    if (error.includes("HTTP 404")) return "Resource not found.";
    if (error.includes("App is locked")) return "App is locked. Please unlock first.";
    return error;
  }
  if (error instanceof Error) return error.message;
  return "An unexpected error occurred.";
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(decimals))} ${sizes[i]}`;
}
