import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSiteStore } from "../../store/sites";
import { wpRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { SkeletonTable } from "../../components/ui/Skeleton";
import { formatRelativeTime } from "../../lib/utils";
import type { WPNavigation } from "../../types/wordpress";
import { RefreshCw, Navigation, Eye, ExternalLink } from "lucide-react";

export function NavigationScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const qc = useQueryClient();
  const [selected, setSelected] = useState<number | null>(null);

  const navsQ = useQuery({
    queryKey: ["navigations", site?.id],
    enabled: !!site,
    queryFn: () =>
      wpRequest<WPNavigation[]>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/navigation",
        queryParams: [["per_page", "50"], ["_fields", "id,title,status,date,modified,slug"]],
      }),
  });

  const selectedNav = navsQ.data?.find((n) => n.id === selected);

  const detailQ = useQuery({
    queryKey: ["navigation-detail", site?.id, selected],
    enabled: !!site && selected !== null,
    queryFn: () =>
      wpRequest<WPNavigation>({
        site: site!,
        method: "GET",
        endpoint: `wp-json/wp/v2/navigation/${selected}`,
        queryParams: [["context", "edit"]],
      }),
  });

  function statusVariant(status: string) {
    if (status === "publish") return "green" as const;
    if (status === "draft") return "amber" as const;
    return "default" as const;
  }

  if (!site) {
    return (
      <AppShell title="Navigation">
        <div className="flex items-center justify-center h-full">
          <p className="text-[var(--text-secondary)]">No site selected</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Navigation"
      actions={
        <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={() => qc.invalidateQueries({ queryKey: ["navigations", site.id] })}>
          Refresh
        </Button>
      }
    >
      <div className="flex h-full overflow-hidden">
        {/* List */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-4xl">
            <p className="text-sm text-[var(--text-muted)] mb-4">
              Block-based navigation menus managed via the WordPress Site Editor.
            </p>

            {navsQ.isLoading ? (
              <SkeletonTable rows={4} cols={4} />
            ) : navsQ.isError ? (
              <div className="p-6 text-center border border-[var(--border-subtle)] rounded-xl">
                <p className="text-sm text-[var(--status-red)]">Failed to load navigation. This feature requires the Gutenberg plugin or WordPress 6.3+.</p>
              </div>
            ) : !navsQ.data?.length ? (
              <div className="flex flex-col items-center justify-center py-14 border border-[var(--border-subtle)] rounded-xl bg-[var(--bg-secondary)]">
                <Navigation size={32} className="text-[var(--text-muted)] mb-3" />
                <p className="text-base font-medium text-[var(--text-primary)]">No navigation menus</p>
                <p className="text-sm text-[var(--text-muted)] mt-1">Create navigation menus in the WordPress Site Editor.</p>
              </div>
            ) : (
              <div className="border border-[var(--border-subtle)] rounded-xl overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Name</th>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Slug</th>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Status</th>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Modified</th>
                      <th className="text-right px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {navsQ.data.map((nav) => (
                      <tr
                        key={nav.id}
                        className={`border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group cursor-pointer ${selected === nav.id ? "bg-[var(--bg-hover)]" : ""}`}
                        onClick={() => setSelected(nav.id === selected ? null : nav.id)}
                      >
                        <td className="px-5 py-4">
                          <span className="font-medium text-[var(--text-primary)]">{nav.title?.rendered || "(no title)"}</span>
                        </td>
                        <td className="px-5 py-4 text-[var(--text-muted)] text-sm font-mono">{nav.slug}</td>
                        <td className="px-5 py-4">
                          <Badge variant={statusVariant(nav.status)}>{nav.status}</Badge>
                        </td>
                        <td className="px-5 py-4 text-[var(--text-muted)] text-sm">{formatRelativeTime(nav.modified ?? nav.date)}</td>
                        <td className="px-5 py-4 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<Eye size={13} />}
                            className="opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={(e) => { e.stopPropagation(); setSelected(nav.id === selected ? null : nav.id); }}
                          >
                            Details
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Detail panel */}
        {selected !== null && (
          <div className="w-80 shrink-0 border-l border-[var(--border-subtle)] overflow-y-auto p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Navigation Details</h3>
              <button onClick={() => setSelected(null)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xs">✕</button>
            </div>
            {detailQ.isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => <div key={i} className="h-6 bg-[var(--bg-tertiary)] rounded animate-pulse" />)}
              </div>
            ) : detailQ.data ? (
              <div className="space-y-4">
                <div>
                  <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-1">Title</p>
                  <p className="text-sm text-[var(--text-primary)] font-medium">{detailQ.data.title?.rendered || "(no title)"}</p>
                </div>
                <div>
                  <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-1">Slug</p>
                  <p className="text-sm text-[var(--text-primary)] font-mono">{detailQ.data.slug}</p>
                </div>
                <div>
                  <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-1">Status</p>
                  <Badge variant={statusVariant(detailQ.data.status)}>{detailQ.data.status}</Badge>
                </div>
                {selectedNav?.link && (
                  <a
                    href={selectedNav.link}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    <ExternalLink size={12} /> View on site
                  </a>
                )}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </AppShell>
  );
}
