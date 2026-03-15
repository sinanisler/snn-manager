import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSiteStore } from "../../store/sites";
import { wpRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { SkeletonTable } from "../../components/ui/Skeleton";
import { formatRelativeTime } from "../../lib/utils";
import type { WPTemplate, WPTemplatePart } from "../../types/wordpress";
import { RefreshCw, FileCode, Eye } from "lucide-react";

type TabType = "templates" | "template-parts";

export function TemplatesScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const qc = useQueryClient();
  const [tab, setTab] = useState<TabType>("templates");
  const [selected, setSelected] = useState<string | null>(null);

  const templatesQ = useQuery({
    queryKey: ["templates", site?.id],
    enabled: !!site && tab === "templates",
    queryFn: () =>
      wpRequest<WPTemplate[]>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/templates",
        queryParams: [["per_page", "100"]],
      }),
  });

  const partsQ = useQuery({
    queryKey: ["template-parts", site?.id],
    enabled: !!site && tab === "template-parts",
    queryFn: () =>
      wpRequest<WPTemplatePart[]>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/template-parts",
        queryParams: [["per_page", "100"]],
      }),
  });

  const items = tab === "templates" ? (templatesQ.data ?? []) : (partsQ.data ?? []);
  const isLoading = tab === "templates" ? templatesQ.isLoading : partsQ.isLoading;
  const isError = tab === "templates" ? templatesQ.isError : partsQ.isError;
  const selectedItem = items.find((t) => t.id === selected);

  function statusVariant(status: string) {
    if (status === "publish") return "green" as const;
    if (status === "draft") return "amber" as const;
    return "default" as const;
  }

  if (!site) {
    return (
      <AppShell title="Templates">
        <div className="flex items-center justify-center h-full">
          <p className="text-[var(--text-secondary)]">No site selected</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Templates"
      actions={
        <Button
          variant="ghost"
          size="sm"
          icon={<RefreshCw size={14} />}
          onClick={() => qc.invalidateQueries({ queryKey: [tab, site.id] })}
        >
          Refresh
        </Button>
      }
    >
      <div className="flex h-full overflow-hidden">
        {/* Main content */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-5xl">
            {/* Tabs */}
            <div className="flex gap-1 mb-5 p-1 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] w-fit">
              {(["templates", "template-parts"] as TabType[]).map((t) => (
                <button
                  key={t}
                  onClick={() => { setTab(t); setSelected(null); }}
                  className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                    tab === t
                      ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm"
                      : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                  }`}
                >
                  {t === "templates" ? "Templates" : "Template Parts"}
                </button>
              ))}
            </div>

            <p className="text-sm text-[var(--text-muted)] mb-4">
              {tab === "templates"
                ? "Block theme templates that define the layout for different page types."
                : "Reusable block template parts (header, footer, sidebar, etc.)."}
            </p>

            {isLoading ? (
              <SkeletonTable rows={5} cols={4} />
            ) : isError ? (
              <div className="p-6 text-center border border-[var(--border-subtle)] rounded-xl">
                <p className="text-sm text-[var(--status-red)]">
                  Failed to load. This feature requires a block theme and WordPress 5.9+.
                </p>
              </div>
            ) : !items.length ? (
              <div className="flex flex-col items-center justify-center py-14 border border-[var(--border-subtle)] rounded-xl bg-[var(--bg-secondary)]">
                <FileCode size={32} className="text-[var(--text-muted)] mb-3" />
                <p className="text-base font-medium text-[var(--text-primary)]">No {tab === "templates" ? "templates" : "template parts"}</p>
                <p className="text-sm text-[var(--text-muted)] mt-1">Your active theme may not be a block theme.</p>
              </div>
            ) : (
              <div className="border border-[var(--border-subtle)] rounded-xl overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Title</th>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Slug</th>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Theme</th>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Modified</th>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Status</th>
                      <th className="text-right px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr
                        key={item.id}
                        className={`border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group cursor-pointer ${selected === item.id ? "bg-[var(--bg-hover)]" : ""}`}
                        onClick={() => setSelected(item.id === selected ? null : item.id)}
                      >
                        <td className="px-5 py-4">
                          <span className="font-medium text-[var(--text-primary)]">{item.title?.rendered || item.slug}</span>
                          {item.is_custom && <Badge variant="blue" className="ml-2">Custom</Badge>}
                        </td>
                        <td className="px-5 py-4 text-[var(--text-muted)] text-sm font-mono">{item.slug}</td>
                        <td className="px-5 py-4 text-[var(--text-muted)] text-sm">{item.theme ?? "—"}</td>
                        <td className="px-5 py-4 text-[var(--text-muted)] text-sm">{formatRelativeTime(item.modified ?? "")}</td>
                        <td className="px-5 py-4">
                          <Badge variant={statusVariant(item.status ?? "publish")}>{item.status ?? "publish"}</Badge>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<Eye size={13} />}
                            className="opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            View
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
        {selected !== null && selectedItem && (
          <div className="w-80 shrink-0 border-l border-[var(--border-subtle)] overflow-y-auto p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Details</h3>
              <button onClick={() => setSelected(null)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xs">✕</button>
            </div>
            <div className="space-y-4">
              <div>
                <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-1">Title</p>
                <p className="text-sm text-[var(--text-primary)] font-medium">{selectedItem.title?.rendered || "(no title)"}</p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-1">Slug</p>
                <p className="text-sm font-mono text-[var(--text-primary)]">{selectedItem.slug}</p>
              </div>
              {selectedItem.theme && (
                <div>
                  <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-1">Theme</p>
                  <p className="text-sm text-[var(--text-primary)]">{selectedItem.theme}</p>
                </div>
              )}
              {selectedItem.description && (
                <div>
                  <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-1">Description</p>
                  <p className="text-sm text-[var(--text-muted)]">{selectedItem.description}</p>
                </div>
              )}
              {selectedItem.content?.raw && (
                <div>
                  <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-2">Block Content Preview</p>
                  <pre className="text-xs text-[var(--text-muted)] bg-[var(--bg-secondary)] p-3 rounded-lg overflow-auto max-h-48 whitespace-pre-wrap break-all">
                    {selectedItem.content.raw.slice(0, 500)}{selectedItem.content.raw.length > 500 ? "…" : ""}
                  </pre>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
