import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSiteStore } from "../../store/sites";
import { wpRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { Skeleton } from "../../components/ui/Skeleton";
import type { WPSidebar, WPWidget } from "../../types/wordpress";
import { RefreshCw, Layout, Layers, Trash2, Eye, EyeOff } from "lucide-react";
import { useToast } from "../../components/ui/Toast";

export function WidgetsScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const qc = useQueryClient();
  const { toast } = useToast();
  const [selectedSidebar, setSelectedSidebar] = useState<string | null>(null);

  const sidebarsQ = useQuery({
    queryKey: ["sidebars", site?.id],
    enabled: !!site,
    queryFn: () => wpRequest<WPSidebar[]>({ site: site!, method: "GET", endpoint: "wp-json/wp/v2/sidebars" }),
  });

  const widgetsQ = useQuery({
    queryKey: ["widgets", site?.id, selectedSidebar],
    enabled: !!site && selectedSidebar !== null,
    queryFn: () =>
      wpRequest<WPWidget[]>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/widgets",
        queryParams: [["sidebar", selectedSidebar!]],
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      wpRequest({
        site: site!,
        method: "DELETE",
        endpoint: `wp-json/wp/v2/widgets/${id}`,
        queryParams: [["force", "true"]],
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["widgets", site?.id] });
      toast({ type: "success", title: "Widget removed" });
    },
    onError: () => toast({ type: "error", title: "Failed to remove widget" }),
  });

  const activeSidebar = sidebarsQ.data?.find((s) => s.id === selectedSidebar);

  function statusVariant(status: string) {
    if (status === "active") return "green" as const;
    if (status === "inactive") return "default" as const;
    return "amber" as const;
  }

  if (!site) {
    return (
      <AppShell title="Widgets">
        <div className="flex items-center justify-center h-full">
          <p className="text-[var(--text-secondary)]">No site selected</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Widgets"
      actions={
        <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={() => qc.invalidateQueries({ queryKey: ["sidebars", site.id] })}>
          Refresh
        </Button>
      }
    >
      <div className="flex h-full overflow-hidden">
        {/* Sidebars list */}
        <div className="w-72 shrink-0 border-r border-[var(--border-subtle)] overflow-y-auto p-4">
          <p className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-3">Widget Areas</p>
          {sidebarsQ.isLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full rounded-lg" />)}
            </div>
          ) : sidebarsQ.isError ? (
            <p className="text-sm text-[var(--status-red)]">Failed to load sidebars</p>
          ) : !sidebarsQ.data?.length ? (
            <p className="text-sm text-[var(--text-muted)]">No widget areas found</p>
          ) : (
            <div className="space-y-1">
              {sidebarsQ.data.map((sidebar) => (
                <div
                  key={sidebar.id}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-lg cursor-pointer transition-colors ${
                    selectedSidebar === sidebar.id
                      ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  }`}
                  onClick={() => setSelectedSidebar(sidebar.id)}
                >
                  <Layout size={14} className="shrink-0 text-[var(--text-muted)]" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm truncate">{sidebar.name}</p>
                    <p className="text-xs text-[var(--text-muted)] truncate">{sidebar.widgets?.length ?? 0} widgets</p>
                  </div>
                  <Badge variant={statusVariant(sidebar.status)}>{sidebar.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Widgets panel */}
        <div className="flex-1 overflow-y-auto p-6">
          {!selectedSidebar ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <Layers size={32} className="text-[var(--text-muted)] mx-auto mb-3" />
                <p className="text-[var(--text-muted)] text-sm">Select a widget area to view its widgets</p>
              </div>
            </div>
          ) : (
            <div className="max-w-3xl">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">{activeSidebar?.name}</h2>
                  {activeSidebar?.description && (
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">{activeSidebar.description}</p>
                  )}
                </div>
                <Badge variant={statusVariant(activeSidebar?.status ?? "")}>{activeSidebar?.status}</Badge>
              </div>

              {widgetsQ.isLoading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}
                </div>
              ) : widgetsQ.isError ? (
                <p className="text-sm text-[var(--status-red)]">Failed to load widgets</p>
              ) : !widgetsQ.data?.length ? (
                <div className="flex flex-col items-center justify-center py-14 border border-[var(--border-subtle)] rounded-xl bg-[var(--bg-secondary)]">
                  <Layers size={28} className="text-[var(--text-muted)] mb-3" />
                  <p className="text-base font-medium text-[var(--text-primary)]">No widgets</p>
                  <p className="text-sm text-[var(--text-muted)] mt-1">This widget area is empty.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {widgetsQ.data.map((widget) => (
                    <div
                      key={widget.id}
                      className="flex items-center gap-4 px-5 py-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] group"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                            {widget.rendered ? "Block Widget" : widget.id_base ?? widget.id}
                          </p>
                          {widget.id_base && (
                            <Badge variant="default">{widget.id_base}</Badge>
                          )}
                        </div>
                          {(widget.instance?.raw?.title as string | undefined) && (
                            <p className="text-xs text-[var(--text-muted)] mt-0.5">{widget.instance.raw!.title as string}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button variant="ghost" size="sm" icon={widget.rendered ? <Eye size={13} /> : <EyeOff size={13} />}>
                          Preview
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Trash2 size={13} />}
                          className="text-[var(--status-red)]"
                          loading={deleteMutation.isPending}
                          onClick={() => deleteMutation.mutate(widget.id)}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
