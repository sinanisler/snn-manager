import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useSiteStore } from "../../store/sites";
import { wpRequest, wpRequestPaginated } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { formatRelativeTime } from "../../lib/utils";
import type { WPPost, WPSite, SiteHealthTestResult } from "../../types/wordpress";
import {
  Globe, Plus, Clock, AlertTriangle, CheckCircle2, XCircle,
  Loader2, FileText, ArrowRight, Activity,
} from "lucide-react";

// ── Site health fetch helper ──────────────────────────────────────────────────

async function fetchSiteHealthTests(site: WPSite): Promise<SiteHealthTestResult[]> {
  const tests = await Promise.allSettled([
    wpRequest<SiteHealthTestResult>({ site, method: "GET", endpoint: "wp-json/wp-site-health/v1/tests/background-updates" }),
    wpRequest<SiteHealthTestResult>({ site, method: "GET", endpoint: "wp-json/wp-site-health/v1/tests/loopback-requests" }),
    wpRequest<SiteHealthTestResult>({ site, method: "GET", endpoint: "wp-json/wp-site-health/v1/tests/https-status" }),
    wpRequest<SiteHealthTestResult>({ site, method: "GET", endpoint: "wp-json/wp-site-health/v1/tests/dotorg-communication" }),
  ]);
  return tests
    .filter((r): r is PromiseFulfilledResult<SiteHealthTestResult> => r.status === "fulfilled")
    .map((r) => r.value);
}

// ── Connection dot ─────────────────────────────────────────────────────────────

function ConnectionDot({ site }: { site: WPSite }) {
  const [status, setStatus] = useState<"checking" | "online" | "offline">("checking");

  useEffect(() => {
    setStatus("checking");
    wpRequest({ site, method: "GET", endpoint: "wp-json/wp/v2/types", queryParams: [["per_page", "1"]] })
      .then(() => setStatus("online"))
      .catch(() => setStatus("offline"));
  }, [site.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (status === "checking") return <span className="w-2 h-2 rounded-full bg-[var(--text-muted)] animate-pulse inline-block" title="Checking…" />;
  if (status === "online") return <span className="w-2 h-2 rounded-full bg-[var(--status-green)] inline-block" title="Online" />;
  return <span className="w-2 h-2 rounded-full bg-[var(--status-red)] inline-block" title="Offline" />;
}

// ── Site row ──────────────────────────────────────────────────────────────────

function SiteRow({ site, isActive, onSelect }: { site: WPSite; isActive: boolean; onSelect: () => void }) {
  const navigate = useNavigate();

  const healthQ = useQuery({
    queryKey: ["home-health", site.id],
    staleTime: 5 * 60_000,
    queryFn: () => fetchSiteHealthTests(site),
  });

  const postsQ = useQuery({
    queryKey: ["home-posts-count", site.id],
    staleTime: 5 * 60_000,
    queryFn: () =>
      wpRequestPaginated<WPPost>({
        site,
        method: "GET",
        endpoint: "wp-json/wp/v2/posts",
        queryParams: [["per_page", "1"], ["status", "publish"]],
      }),
  });

  const pagesQ = useQuery({
    queryKey: ["home-pages-count", site.id],
    staleTime: 5 * 60_000,
    queryFn: () =>
      wpRequestPaginated<WPPost>({
        site,
        method: "GET",
        endpoint: "wp-json/wp/v2/pages",
        queryParams: [["per_page", "1"]],
      }),
  });

  const goodCount = (healthQ.data ?? []).filter((t) => t != null && t.status === "good").length;
  const warnCount = (healthQ.data ?? []).filter((t) => t != null && t.status === "recommended").length;
  const critCount = (healthQ.data ?? []).filter((t) => t != null && t.status === "critical").length;

  function handleManage(e: React.MouseEvent) {
    e.stopPropagation();
    onSelect();
    navigate("/dashboard");
  }

  return (
    <div
      className={`relative flex items-center gap-5 px-5 py-4 rounded-xl border transition-all cursor-pointer group ${
        isActive
          ? "border-[var(--border-default)] bg-[var(--bg-secondary)]"
          : "border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:border-[var(--border-default)] hover:bg-[var(--bg-elevated)]"
      }`}
      onClick={() => { onSelect(); navigate("/dashboard"); }}
    >
      {isActive && (
        <div className="absolute left-0 top-3 bottom-3 w-0.5 rounded-full bg-[var(--text-primary)]" />
      )}

      {/* Site identity */}
      <div className="flex items-center gap-3 w-[210px] shrink-0 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
          <Globe size={15} className="text-[var(--text-muted)]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[var(--text-primary)] truncate leading-tight">
            {site.name || site.url}
          </p>
          <p className="text-xs text-[var(--text-muted)] truncate">{site.url}</p>
        </div>
      </div>

      {/* Connection status */}
      <div className="shrink-0">
        <ConnectionDot site={site} />
      </div>

      {/* Posts count */}
      <div className="flex items-center gap-1 w-[88px] shrink-0">
        <FileText size={12} className="text-[var(--text-muted)] shrink-0" />
        {postsQ.isLoading ? (
          <span className="text-xs text-[var(--text-muted)] tabular-nums">…</span>
        ) : (
          <span className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">{postsQ.data?.total ?? "—"}</span>
        )}
        <span className="text-xs text-[var(--text-muted)]">posts</span>
      </div>

      {/* Pages count */}
      <div className="flex items-center gap-1 w-[88px] shrink-0">
        {pagesQ.isLoading ? (
          <span className="text-xs text-[var(--text-muted)] tabular-nums">…</span>
        ) : (
          <span className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">{pagesQ.data?.total ?? "—"}</span>
        )}
        <span className="text-xs text-[var(--text-muted)]">pages</span>
      </div>

      {/* Health summary — always visible */}
      <div className="flex items-center gap-3 flex-1 min-w-0">
        {healthQ.isLoading ? (
          <span className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Loader2 size={11} className="animate-spin" />
            Checking health…
          </span>
        ) : healthQ.isError ? (
          <span className="text-xs text-[var(--text-muted)]">Health N/A</span>
        ) : (
          <>
            <span className="flex items-center gap-1 text-xs font-medium text-[var(--status-green)]">
              <CheckCircle2 size={12} />{goodCount} good
            </span>
            {warnCount > 0 && (
              <span className="flex items-center gap-1 text-xs font-medium text-[var(--status-amber)]">
                <AlertTriangle size={12} />{warnCount} warn
              </span>
            )}
            {critCount > 0 && (
              <span className="flex items-center gap-1 text-xs font-medium text-[var(--status-red)]">
                <XCircle size={12} />{critCount} crit
              </span>
            )}
          </>
        )}
      </div>

      {/* Badges + last seen */}
      <div className="flex items-center gap-2 shrink-0">
        {site.wooEnabled && (
          <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-[var(--status-blue-bg)] text-[var(--status-blue)]">
            WooCommerce
          </span>
        )}
        {isActive && (
          <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-[var(--bg-active)] text-[var(--text-secondary)]">
            Active
          </span>
        )}
        <span className="flex items-center gap-1 text-xs text-[var(--text-muted)]">
          <Clock size={10} />
          {site.lastSeen ? formatRelativeTime(new Date(site.lastSeen).toISOString()) : "Never"}
        </span>
      </div>

      {/* Manage button */}
      <Button
        variant="ghost"
        size="sm"
        icon={<ArrowRight size={13} />}
        className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
        onClick={handleManage}
      >
        Manage
      </Button>
    </div>
  );
}

// ── Main screen ────────────────────────────────────────────────────────────────

export function HomeDashboard() {
  const navigate = useNavigate();
  const { sites, activeSiteId, setActiveSite } = useSiteStore();

  return (
    <AppShell
      title="SNN WP Manager"
      actions={
        <Button
          variant="primary"
          size="sm"
          icon={<Plus size={14} />}
          onClick={() => navigate("/onboarding/url")}
        >
          Add Site
        </Button>
      }
    >
      <div className="overflow-y-auto h-full p-8">
        <div className="max-w-5xl mx-auto">
          {/* Header */}
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">Your Sites</h2>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              {sites.length === 0
                ? "No sites connected yet."
                : `${sites.length} site${sites.length > 1 ? "s" : ""} connected`}
            </p>
          </div>

          {sites.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-24 text-center">
              <div className="w-16 h-16 rounded-2xl bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] flex items-center justify-center mb-5">
                <Globe size={28} className="text-[var(--text-muted)]" />
              </div>
              <h3 className="text-lg font-semibold text-[var(--text-primary)] mb-2">No sites yet</h3>
              <p className="text-sm text-[var(--text-muted)] mb-6 max-w-xs">
                Connect your first WordPress site to start managing it from here.
              </p>
              <Button variant="primary" icon={<Plus size={14} />} onClick={() => navigate("/onboarding/url")}>
                Connect a site
              </Button>
            </div>
          ) : (
            <>
              {/* Column headers */}
              <div className="flex items-center gap-5 px-5 mb-2">
                <div className="w-[210px] shrink-0 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Site</div>
                <div className="w-4 shrink-0" />
                <div className="w-[88px] shrink-0 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Posts</div>
                <div className="w-[88px] shrink-0 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Pages</div>
                <div className="flex-1 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Health</div>
                <div className="shrink-0 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Info</div>
                <div className="w-[88px]" />
              </div>

              {/* Site rows */}
              <div className="space-y-2">
                {sites.map((site) => (
                  <SiteRow
                    key={site.id}
                    site={site}
                    isActive={site.id === activeSiteId}
                    onSelect={() => setActiveSite(site.id)}
                  />
                ))}
              </div>

              {/* Add another site */}
              <button
                onClick={() => navigate("/onboarding/url")}
                className="mt-3 w-full rounded-xl border border-dashed border-[var(--border-subtle)] hover:border-[var(--border-default)] hover:bg-[var(--bg-hover)] transition-all py-3 flex items-center justify-center gap-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <Plus size={15} />
                <span className="text-sm font-medium">Add another site</span>
              </button>

              {/* Summary stats */}
              <div className="mt-8 pt-6 border-t border-[var(--border-subtle)]">
                <div className="flex items-center gap-2 mb-4">
                  <Activity size={14} className="text-[var(--text-muted)]" />
                  <h3 className="text-sm font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Overview</h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: "Total Sites", value: sites.length, color: "text-[var(--text-primary)]" },
                    { label: "WooCommerce", value: sites.filter((s) => s.wooEnabled).length, color: "text-[var(--status-blue)]" },
                    { label: "Active", value: sites.filter((s) => s.id === activeSiteId).length, color: "text-[var(--status-green)]" },
                    {
                      label: "Used Today",
                      value: sites.filter((s) => s.lastSeen && Date.now() - s.lastSeen < 24 * 60 * 60 * 1000).length,
                      color: "text-[var(--text-primary)]",
                    },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                      <p className={`text-2xl font-bold ${color}`}>{value}</p>
                      <p className="text-xs text-[var(--text-muted)] mt-1 uppercase tracking-wider">{label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
