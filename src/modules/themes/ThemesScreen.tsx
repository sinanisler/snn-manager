import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSiteStore } from "../../store/sites";
import { wpRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { SkeletonTable } from "../../components/ui/Skeleton";
import type { WPTheme } from "../../types/wordpress";
import { RefreshCw, Palette, CheckCircle2, ExternalLink } from "lucide-react";
import { useToast } from "../../components/ui/Toast";

export function ThemesScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const qc = useQueryClient();
  const { toast } = useToast();
  const [selected, setSelected] = useState<string | null>(null);

  const themesQ = useQuery({
    queryKey: ["themes", site?.id],
    enabled: !!site,
    queryFn: () =>
      wpRequest<WPTheme[]>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/themes",
        queryParams: [["per_page", "100"]],
      }),
  });

  const activeTheme = themesQ.data?.find((t) => t.status === "active");
  const selectedTheme = themesQ.data?.find((t) => t.stylesheet === selected);

  const activateMutation = useMutation({
    mutationFn: (stylesheet: string) =>
      wpRequest<WPTheme>({
        site: site!,
        method: "POST",
        endpoint: `wp-json/wp/v2/themes/${stylesheet}`,
        body: { status: "active" },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["themes", site?.id] });
      toast({ type: "success", title: "Theme activated" });
    },
    onError: () => toast({ type: "error", title: "Failed to activate theme" }),
  });

  if (!site) {
    return (
      <AppShell title="Themes">
        <div className="flex items-center justify-center h-full">
          <p className="text-[var(--text-secondary)]">No site selected</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Themes"
      actions={
        <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={() => qc.invalidateQueries({ queryKey: ["themes", site.id] })}>
          Refresh
        </Button>
      }
    >
      <div className="flex h-full overflow-hidden">
        {/* Theme grid */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-5xl">
            {activeTheme && (
              <div className="mb-6 px-5 py-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex items-center gap-4">
                <CheckCircle2 size={18} className="text-[var(--status-green)] shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[var(--text-primary)]">Active Theme: {activeTheme.name?.rendered || activeTheme.stylesheet}</p>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">v{activeTheme.version} by {activeTheme.author?.rendered ?? "Unknown"}</p>
                </div>
                {activeTheme.is_block_theme && <Badge variant="blue">Block Theme</Badge>}
              </div>
            )}

            {themesQ.isLoading ? (
              <SkeletonTable rows={4} cols={4} />
            ) : themesQ.isError ? (
              <div className="p-6 text-center border border-[var(--border-subtle)] rounded-xl">
                <p className="text-sm text-[var(--status-red)]">Failed to load themes</p>
              </div>
            ) : !themesQ.data?.length ? (
              <div className="flex flex-col items-center justify-center py-14 border border-[var(--border-subtle)] rounded-xl bg-[var(--bg-secondary)]">
                <Palette size={32} className="text-[var(--text-muted)] mb-3" />
                <p className="text-base font-medium text-[var(--text-primary)]">No themes found</p>
              </div>
            ) : (
              <div className="border border-[var(--border-subtle)] rounded-xl overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Theme</th>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Author</th>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Version</th>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Type</th>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Status</th>
                      <th className="text-right px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {themesQ.data.map((theme) => {
                      const isActive = theme.status === "active";
                      return (
                        <tr
                          key={theme.stylesheet}
                          className={`border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group cursor-pointer ${selected === theme.stylesheet ? "bg-[var(--bg-hover)]" : ""}`}
                          onClick={() => setSelected(theme.stylesheet === selected ? null : theme.stylesheet)}
                        >
                          <td className="px-5 py-4">
                            <div>
                              <p className="font-medium text-[var(--text-primary)]">{theme.name?.rendered || theme.stylesheet}</p>
                              <p className="text-xs text-[var(--text-muted)] font-mono mt-0.5">{theme.stylesheet}</p>
                            </div>
                          </td>
                          <td className="px-5 py-4 text-[var(--text-muted)] text-sm">{theme.author?.rendered ?? "—"}</td>
                          <td className="px-5 py-4 text-[var(--text-muted)] text-sm">{theme.version ?? "—"}</td>
                          <td className="px-5 py-4">
                            {theme.is_block_theme ? <Badge variant="blue">Block</Badge> : <Badge variant="default">Classic</Badge>}
                          </td>
                          <td className="px-5 py-4">
                            {isActive ? <Badge variant="green">Active</Badge> : <Badge variant="default">Inactive</Badge>}
                          </td>
                          <td className="px-5 py-4 text-right">
                            {!isActive && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="opacity-0 group-hover:opacity-100 transition-opacity"
                                loading={activateMutation.isPending}
                                onClick={(e) => { e.stopPropagation(); activateMutation.mutate(theme.stylesheet); }}
                              >
                                Activate
                              </Button>
                            )}
                            {isActive && <span className="text-xs text-[var(--status-green)]">✓ Active</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Detail panel */}
        {selected !== null && selectedTheme && (
          <div className="w-80 shrink-0 border-l border-[var(--border-subtle)] overflow-y-auto p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Theme Details</h3>
              <button onClick={() => setSelected(null)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xs">✕</button>
            </div>
            <div className="space-y-4">
              <div>
                <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-1">Name</p>
                <p className="text-sm font-medium text-[var(--text-primary)]">{selectedTheme.name?.rendered || selectedTheme.stylesheet}</p>
              </div>
              {selectedTheme.description?.rendered && (
                <div>
                  <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-1">Description</p>
                  <p className="text-sm text-[var(--text-muted)]" dangerouslySetInnerHTML={{ __html: selectedTheme.description.rendered }} />
                </div>
              )}
              <div>
                <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-1">Version</p>
                <p className="text-sm text-[var(--text-primary)]">{selectedTheme.version ?? "—"}</p>
              </div>
              {selectedTheme.requires_php && (
                <div>
                  <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-1">Requires PHP</p>
                  <p className="text-sm text-[var(--text-primary)]">{selectedTheme.requires_php}</p>
                </div>
              )}
              {selectedTheme.requires_wp && (
                <div>
                  <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-1">Requires WP</p>
                  <p className="text-sm text-[var(--text-primary)]">{selectedTheme.requires_wp}</p>
                </div>
              )}
              {selectedTheme.theme_uri?.raw && (
                <a
                  href={selectedTheme.theme_uri.raw}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                >
                  <ExternalLink size={12} /> Theme URI
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
