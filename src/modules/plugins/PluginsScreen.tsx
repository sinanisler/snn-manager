import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSiteStore } from "../../store/sites";
import { wpRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { SkeletonTable } from "../../components/ui/Skeleton";
import type { WPPlugin } from "../../types/wordpress";
import { RefreshCw, Puzzle, Play, Pause, Trash2, Search } from "lucide-react";
import { useToast } from "../../components/ui/Toast";

export function PluginsScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const qc = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  const pluginsQ = useQuery({
    queryKey: ["plugins", site?.id],
    enabled: !!site,
    queryFn: () =>
      wpRequest<WPPlugin[]>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/plugins",
        queryParams: [["per_page", "100"]],
      }),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ plugin, status }: { plugin: string; status: "active" | "inactive" }) =>
      wpRequest<WPPlugin>({
        site: site!,
        method: "PUT",
        endpoint: `wp-json/wp/v2/plugins/${plugin.replace("/", "%2F")}`,
        body: { status },
      }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["plugins", site?.id] });
      toast({ type: "success", title: vars.status === "active" ? "Plugin activated" : "Plugin deactivated" });
    },
    onError: () => toast({ type: "error", title: "Failed to update plugin" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (plugin: string) =>
      wpRequest({
        site: site!,
        method: "DELETE",
        endpoint: `wp-json/wp/v2/plugins/${plugin.replace("/", "%2F")}`,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["plugins", site?.id] });
      toast({ type: "success", title: "Plugin deleted" });
    },
    onError: () => toast({ type: "error", title: "Failed to delete plugin" }),
  });

  const filtered = (pluginsQ.data ?? []).filter((p) => {
    const matchSearch = !search || p.name.toLowerCase().includes(search.toLowerCase()) || p.plugin.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "all" || p.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const activeCount = pluginsQ.data?.filter((p) => p.status === "active").length ?? 0;
  const inactiveCount = pluginsQ.data?.filter((p) => p.status === "inactive").length ?? 0;

  if (!site) {
    return (
      <AppShell title="Plugins">
        <div className="flex items-center justify-center h-full">
          <p className="text-[var(--text-secondary)]">No site selected</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Plugins"
      actions={
        <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={() => qc.invalidateQueries({ queryKey: ["plugins", site.id] })}>
          Refresh
        </Button>
      }
    >
      <div className="overflow-y-auto h-full p-6">
        <div className="max-w-5xl">
          {/* Stats row */}
          <div className="flex gap-4 mb-5">
            <div className="px-4 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-center">
              <p className="text-xl font-bold text-[var(--text-primary)]">{pluginsQ.data?.length ?? "—"}</p>
              <p className="text-xs text-[var(--text-muted)]">Total</p>
            </div>
            <div className="px-4 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-center">
              <p className="text-xl font-bold text-[var(--status-green)]">{activeCount}</p>
              <p className="text-xs text-[var(--text-muted)]">Active</p>
            </div>
            <div className="px-4 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-center">
              <p className="text-xl font-bold text-[var(--text-muted)]">{inactiveCount}</p>
              <p className="text-xs text-[var(--text-muted)]">Inactive</p>
            </div>
          </div>

          {/* Filters */}
          <div className="flex gap-3 mb-4 flex-wrap">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                placeholder="Search plugins…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--border-default)]"
              />
            </div>
            <div className="flex gap-1 p-1 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)]">
              {(["all", "active", "inactive"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors capitalize ${
                    statusFilter === s
                      ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Plugin list */}
          {pluginsQ.isLoading ? (
            <SkeletonTable rows={5} cols={4} />
          ) : pluginsQ.isError ? (
            <div className="p-6 text-center border border-[var(--border-subtle)] rounded-xl">
              <p className="text-sm text-[var(--status-red)]">
                Failed to load plugins. Ensure the REST API and plugin management is enabled.
              </p>
            </div>
          ) : !filtered.length ? (
            <div className="flex flex-col items-center justify-center py-14 border border-[var(--border-subtle)] rounded-xl bg-[var(--bg-secondary)]">
              <Puzzle size={32} className="text-[var(--text-muted)] mb-3" />
              <p className="text-base font-medium text-[var(--text-primary)]">
                {search ? "No plugins match your search" : "No plugins found"}
              </p>
            </div>
          ) : (
            <div className="border border-[var(--border-subtle)] rounded-xl overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                    <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Plugin</th>
                    <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Author</th>
                    <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Version</th>
                    <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Status</th>
                    <th className="text-right px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((plugin) => {
                    const isActive = plugin.status === "active";
                    return (
                      <tr key={plugin.plugin} className="border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group">
                        <td className="px-5 py-4">
                          <p className="font-medium text-[var(--text-primary)]">{plugin.name}</p>
                          <p className="text-xs text-[var(--text-muted)] font-mono mt-0.5">{plugin.plugin}</p>
                          {plugin.description?.rendered && (
                            <p className="text-xs text-[var(--text-muted)] mt-1 max-w-[400px] line-clamp-1" dangerouslySetInnerHTML={{ __html: plugin.description.rendered }} />
                          )}
                        </td>
                        <td className="px-5 py-4 text-[var(--text-muted)] text-sm">
                          {typeof plugin.author === "string"
                            ? plugin.author || "—"
                            : plugin.author?.rendered
                              ? <span dangerouslySetInnerHTML={{ __html: plugin.author.rendered }} />
                              : "—"}
                        </td>
                        <td className="px-5 py-4 text-[var(--text-muted)] text-sm">{plugin.version ?? "—"}</td>
                        <td className="px-5 py-4">
                          {isActive ? <Badge variant="green">Active</Badge> : <Badge variant="default">Inactive</Badge>}
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={isActive ? <Pause size={13} /> : <Play size={13} />}
                              loading={toggleMutation.isPending && toggleMutation.variables?.plugin === plugin.plugin}
                              onClick={() => toggleMutation.mutate({ plugin: plugin.plugin, status: isActive ? "inactive" : "active" })}
                            >
                              {isActive ? "Deactivate" : "Activate"}
                            </Button>
                            {!isActive && (
                              <Button
                                variant="ghost"
                                size="sm"
                                icon={<Trash2 size={13} />}
                                className="text-[var(--status-red)]"
                                loading={deleteMutation.isPending}
                                onClick={() => deleteMutation.mutate(plugin.plugin)}
                              >
                                Delete
                              </Button>
                            )}
                          </div>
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
    </AppShell>
  );
}
