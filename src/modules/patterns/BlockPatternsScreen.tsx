import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSiteStore } from "../../store/sites";
import { wpRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { Skeleton } from "../../components/ui/Skeleton";
import type { WPBlockPattern, WPBlockPatternCategory } from "../../types/wordpress";
import { RefreshCw, Blocks, Search } from "lucide-react";

export function BlockPatternsScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const patternsQ = useQuery({
    queryKey: ["block-patterns", site?.id],
    enabled: !!site,
    queryFn: () =>
      wpRequest<WPBlockPattern[]>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/block-patterns/patterns",
      }),
  });

  const categoriesQ = useQuery({
    queryKey: ["block-pattern-categories", site?.id],
    enabled: !!site,
    queryFn: () =>
      wpRequest<WPBlockPatternCategory[]>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/block-patterns/categories",
      }),
  });

  const filtered = (patternsQ.data ?? []).filter((p) => {
    const matchSearch = !search || p.title.toLowerCase().includes(search.toLowerCase());
    const matchCat = categoryFilter === "all" || (p.categories ?? []).includes(categoryFilter);
    return matchSearch && matchCat;
  });

  if (!site) {
    return (
      <AppShell title="Block Patterns">
        <div className="flex items-center justify-center h-full">
          <p className="text-[var(--text-secondary)]">No site selected</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Block Patterns"
      actions={
        <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={() => qc.invalidateQueries({ queryKey: ["block-patterns", site.id] })}>
          Refresh
        </Button>
      }
    >
      <div className="overflow-y-auto h-full p-6">
        <div className="max-w-6xl">
          <p className="text-sm text-[var(--text-muted)] mb-4">
            Registered block patterns available for insertion in the block editor.
          </p>

          {/* Filters */}
          <div className="flex gap-3 mb-5 flex-wrap">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                placeholder="Search patterns…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--border-default)]"
              />
            </div>
            {(categoriesQ.data?.length ?? 0) > 0 && (
              <div className="flex gap-1 p-1 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] overflow-x-auto">
                <button
                  onClick={() => setCategoryFilter("all")}
                  className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    categoryFilter === "all" ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]" : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                  }`}
                >
                  All
                </button>
                {categoriesQ.data!.map((cat) => (
                  <button
                    key={cat.name}
                    onClick={() => setCategoryFilter(cat.name)}
                    className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      categoryFilter === cat.name ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]" : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Patterns */}
          {patternsQ.isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-40 rounded-xl" />)}
            </div>
          ) : patternsQ.isError ? (
            <div className="p-6 text-center border border-[var(--border-subtle)] rounded-xl">
              <p className="text-sm text-[var(--status-red)]">
                Failed to load patterns. This feature requires WordPress 5.5+ with block editor enabled.
              </p>
            </div>
          ) : !filtered.length ? (
            <div className="flex flex-col items-center justify-center py-14 border border-[var(--border-subtle)] rounded-xl bg-[var(--bg-secondary)]">
              <Blocks size={32} className="text-[var(--text-muted)] mb-3" />
              <p className="text-base font-medium text-[var(--text-primary)]">
                {search ? "No patterns match your search" : "No block patterns found"}
              </p>
            </div>
          ) : (
            <>
              <p className="text-xs text-[var(--text-muted)] mb-3">{filtered.length} pattern{filtered.length !== 1 ? "s" : ""}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filtered.map((pattern, i) => (
                  <div
                    key={i}
                    className="flex flex-col gap-3 p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <div className="flex-1">
                      <p className="text-sm font-medium text-[var(--text-primary)]">{pattern.title}</p>
                      {pattern.description && (
                        <p className="text-xs text-[var(--text-muted)] mt-1 line-clamp-2">{pattern.description}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(pattern.categories ?? []).map((cat) => (
                        <Badge key={cat} variant="default">{cat}</Badge>
                      ))}
                      {pattern.keywords?.slice(0, 2).map((kw) => (
                        <Badge key={kw} variant="default">{kw}</Badge>
                      ))}
                    </div>
                    {pattern.viewport_width && (
                      <p className="text-xs text-[var(--text-muted)]">Viewport: {pattern.viewport_width}px</p>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
