import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSiteStore } from "../../store/sites";
import { wpRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Skeleton } from "../../components/ui/Skeleton";
import type { SiteHealthTestResult, SiteHealthDirectorySizes } from "../../types/wordpress";
import { RefreshCw, CheckCircle2, AlertTriangle, XCircle, Info, Shield, HardDrive } from "lucide-react";
import { formatBytes } from "../../lib/utils";

const HEALTH_ENDPOINTS = [
  { key: "background-updates", label: "Background Updates" },
  { key: "loopback-requests", label: "Loopback Requests" },
  { key: "https-status", label: "HTTPS Status" },
  { key: "dotorg-communication", label: "WordPress.org Communication" },
  { key: "authorization-header", label: "Authorization Header" },
  { key: "page-cache", label: "Page Cache" },
  { key: "rest-availability", label: "REST API Availability" },
] as const;

export function SiteHealthScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const qc = useQueryClient();

  const testsQ = useQuery({
    queryKey: ["site-health-full", site?.id],
    enabled: !!site,
    queryFn: async (): Promise<SiteHealthTestResult[]> => {
      const results = await Promise.allSettled(
        HEALTH_ENDPOINTS.map(({ key }) =>
          wpRequest<SiteHealthTestResult>({ site: site!, method: "GET", endpoint: `wp-json/wp-site-health/v1/tests/${key}` })
        )
      );
      return results.map((r, i): SiteHealthTestResult => {
        if (r.status === "fulfilled" && r.value) return r.value;
        return {
          test: HEALTH_ENDPOINTS[i].key,
          status: "informational",
          label: HEALTH_ENDPOINTS[i].label,
          description: "This test is not available or failed to run.",
          actions: "",
          badge: { label: "N/A", color: "gray" },
        };
      });
    },
  });

  const dirSizesQ = useQuery({
    queryKey: ["site-health-dir-sizes", site?.id],
    enabled: !!site,
    queryFn: () =>
      wpRequest<SiteHealthDirectorySizes>({ site: site!, method: "GET", endpoint: "wp-json/wp-site-health/v1/directory-sizes" }),
  });

  const results = testsQ.data ?? [];
  const goodCount = results.filter((t) => t.status === "good").length;
  const warnCount = results.filter((t) => t.status === "recommended").length;
  const critCount = results.filter((t) => t.status === "critical").length;
  const errorCount = results.filter((t) => t.status === "informational").length;

  function StatusIcon({ status }: { status: string }) {
    if (status === "good") return <CheckCircle2 size={18} className="text-[var(--status-green)] shrink-0" />;
    if (status === "critical") return <XCircle size={18} className="text-[var(--status-red)] shrink-0" />;
    if (status === "recommended") return <AlertTriangle size={18} className="text-[var(--status-amber)] shrink-0" />;
    return <Info size={18} className="text-[var(--text-muted)] shrink-0" />;
  }

  function statusBg(status: string) {
    if (status === "good") return "border-[color-mix(in_srgb,var(--status-green)_20%,transparent)]";
    if (status === "critical") return "border-[color-mix(in_srgb,var(--status-red)_30%,transparent)]";
    if (status === "recommended") return "border-[color-mix(in_srgb,var(--status-amber)_25%,transparent)]";
    return "border-[var(--border-subtle)]";
  }

  if (!site) {
    return (
      <AppShell title="Site Health">
        <div className="flex items-center justify-center h-full">
          <p className="text-[var(--text-secondary)]">No site selected</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Site Health"
      actions={
        <Button
          variant="ghost"
          size="sm"
          icon={<RefreshCw size={14} />}
          onClick={() => {
            qc.invalidateQueries({ queryKey: ["site-health-full", site.id] });
            qc.invalidateQueries({ queryKey: ["site-health-dir-sizes", site.id] });
          }}
        >
          Re-run Tests
        </Button>
      }
    >
      <div className="overflow-y-auto h-full p-6">
        <div className="max-w-4xl space-y-8">
          {/* Overview */}
          <section>
            <div className="flex items-center gap-2 mb-4">
              <Shield size={16} className="text-[var(--text-muted)]" />
              <h2 className="text-sm font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Health Overview</h2>
            </div>
            <div className="flex gap-3 flex-wrap">
              {[
                { label: "Good", count: goodCount, color: "var(--status-green)" },
                { label: "Recommended", count: warnCount, color: "var(--status-amber)" },
                { label: "Critical", count: critCount, color: "var(--status-red)" },
                { label: "Error / N/A", count: errorCount, color: "var(--text-muted)" },
              ].map(({ label, count, color }) => (
                <div
                  key={label}
                  className="flex-1 min-w-[100px] px-4 py-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-center"
                >
                  <p className="text-2xl font-bold" style={{ color }}>{count}</p>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">{label}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Tests */}
          <section>
            <div className="flex items-center gap-2 mb-4">
              <h2 className="text-sm font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Test Results</h2>
            </div>
            {testsQ.isLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {HEALTH_ENDPOINTS.map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
              </div>
            ) : testsQ.isError ? (
              <div className="p-6 text-center border border-[var(--border-subtle)] rounded-xl">
                <p className="text-sm text-[var(--status-red)]">
                  Site Health API not available. Requires WordPress 5.2+ with WP_DEBUG disabled.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {results.map((test, i) => (
                  <div
                    key={i}
                    className={`flex gap-3 px-4 py-4 rounded-xl border bg-[var(--bg-secondary)] ${statusBg(test.status)}`}
                  >
                    <StatusIcon status={test.status} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[var(--text-primary)] leading-snug">
                        {test.label || test.test}
                      </p>
                      {test.description && (
                        <p
                          className="text-xs text-[var(--text-muted)] mt-1 line-clamp-3"
                          dangerouslySetInnerHTML={{ __html: test.description }}
                        />
                      )}
                      {test.actions && (
                        <p
                          className="text-xs text-[var(--text-muted)] mt-1 line-clamp-2"
                          dangerouslySetInnerHTML={{ __html: test.actions }}
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Directory sizes */}
          <section>
            <div className="flex items-center gap-2 mb-4">
              <HardDrive size={16} className="text-[var(--text-muted)]" />
              <h2 className="text-sm font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Directory Sizes</h2>
            </div>
            {dirSizesQ.isLoading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-10 rounded-lg" />)}
              </div>
            ) : dirSizesQ.isError || !dirSizesQ.data ? (
              <p className="text-sm text-[var(--text-muted)]">Directory size data not available.</p>
            ) : (
              <div className="border border-[var(--border-subtle)] rounded-xl overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                      <th className="text-left px-5 py-3 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Directory</th>
                      <th className="text-right px-5 py-3 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Size</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(dirSizesQ.data).map(([key, entry]) => {
                      if (!entry || typeof entry !== "object") return null;
                      const e = entry as { size?: number; debug?: string; label?: string };
                      return (
                        <tr key={key} className="border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-hover)]">
                          <td className="px-5 py-3 text-sm text-[var(--text-primary)]">{e.label ?? key}</td>
                          <td className="px-5 py-3 text-sm text-[var(--text-muted)] text-right font-mono">
                            {typeof e.size === "number" ? formatBytes(e.size) : e.debug ?? "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
