import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSiteStore } from "../../store/sites";
import { wpRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Badge } from "../../components/ui/Badge";
import { Skeleton } from "../../components/ui/Skeleton";
import type { WPMenu, WPMenuItem, WPMenuLocation } from "../../types/wordpress";
import { Plus, Trash2, RefreshCw, ChevronDown, ChevronRight, Menu } from "lucide-react";

export function MenusScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const qc = useQueryClient();
  const [selected, setSelected] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");

  const menusQ = useQuery({
    queryKey: ["menus", site?.id],
    enabled: !!site,
    queryFn: () => wpRequest<WPMenu[]>({ site: site!, method: "GET", endpoint: "wp-json/wp/v2/menus" }),
  });

  const locationsQ = useQuery({
    queryKey: ["menu-locations", site?.id],
    enabled: !!site,
    queryFn: () => wpRequest<WPMenuLocation[]>({ site: site!, method: "GET", endpoint: "wp-json/wp/v2/menu-locations" }),
  });

  const itemsQ = useQuery({
    queryKey: ["menu-items", site?.id, selected],
    enabled: !!site && selected !== null,
    queryFn: () =>
      wpRequest<WPMenuItem[]>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/menu-items",
        queryParams: [["menus", String(selected)], ["per_page", "100"]],
      }),
  });

  const createMutation = useMutation({
    mutationFn: (name: string) =>
      wpRequest<WPMenu>({
        site: site!,
        method: "POST",
        endpoint: "wp-json/wp/v2/menus",
        body: { name },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["menus", site?.id] });
      setCreating(false);
      setNewName("");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      wpRequest({ site: site!, method: "DELETE", endpoint: `wp-json/wp/v2/menus/${id}`, queryParams: [["force", "true"]] }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["menus", site?.id] });
      if (selected !== null) setSelected(null);
    },
  });

  const selectedMenu = menusQ.data?.find((m) => m.id === selected);

  function toggleExpand(id: number) {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function buildTree(items: WPMenuItem[]): WPMenuItem[] {
    const roots = items.filter((i) => !i.parent || i.parent === 0);
    return roots;
  }

  function getChildren(items: WPMenuItem[], parentId: number): WPMenuItem[] {
    return items.filter((i) => i.parent === parentId);
  }

  function renderItem(item: WPMenuItem, items: WPMenuItem[], depth = 0): React.ReactNode {
    const children = getChildren(items, item.id);
    const hasChildren = children.length > 0;
    const isExpanded = expanded.has(item.id);
    return (
      <div key={item.id}>
        <div
          className="flex items-center gap-2 px-4 py-2.5 hover:bg-[var(--bg-hover)] transition-colors border-b border-[var(--border-subtle)] last:border-0"
          style={{ paddingLeft: `${16 + depth * 24}px` }}
        >
          {hasChildren ? (
            <button onClick={() => toggleExpand(item.id)} className="text-[var(--text-muted)] shrink-0">
              {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          ) : (
            <span className="w-[14px] shrink-0" />
          )}
          <span className="flex-1 text-sm text-[var(--text-primary)] truncate">{item.title?.rendered || "(no title)"}</span>
          <span className="text-xs text-[var(--text-muted)] truncate max-w-[160px]">{item.url}</span>
          <Badge variant="default">{item.type || "custom"}</Badge>
          <span className="text-xs text-[var(--text-muted)]">#{item.menu_order}</span>
        </div>
        {isExpanded && children.map((child) => renderItem(child, items, depth + 1))}
      </div>
    );
  }

  if (!site) {
    return (
      <AppShell title="Menus">
        <div className="flex items-center justify-center h-full">
          <p className="text-[var(--text-secondary)]">No site selected</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Menus"
      actions={
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={() => qc.invalidateQueries({ queryKey: ["menus", site.id] })}>
            Refresh
          </Button>
          <Button variant="primary" size="sm" icon={<Plus size={14} />} onClick={() => setCreating(true)}>
            New Menu
          </Button>
        </div>
      }
    >
      <div className="flex h-full overflow-hidden">
        {/* Menu list sidebar */}
        <div className="w-72 shrink-0 border-r border-[var(--border-subtle)] overflow-y-auto">
          <div className="p-4">
            {creating && (
              <div className="mb-3 space-y-2">
                <Input
                  label="Menu name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && newName.trim() && createMutation.mutate(newName.trim())}
                />
                <div className="flex gap-2">
                  <Button variant="primary" size="sm" loading={createMutation.isPending} onClick={() => newName.trim() && createMutation.mutate(newName.trim())}>
                    Create
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => { setCreating(false); setNewName(""); }}>Cancel</Button>
                </div>
              </div>
            )}

            {menusQ.isLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full rounded-lg" />)}
              </div>
            ) : menusQ.isError ? (
              <p className="text-sm text-[var(--status-red)]">Failed to load menus</p>
            ) : !menusQ.data?.length ? (
              <p className="text-sm text-[var(--text-muted)]">No menus found</p>
            ) : (
              <div className="space-y-1">
                {menusQ.data.map((menu) => (
                  <div
                    key={menu.id}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-lg cursor-pointer transition-colors group ${
                      selected === menu.id
                        ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                    }`}
                    onClick={() => setSelected(menu.id)}
                  >
                    <Menu size={14} className="shrink-0 text-[var(--text-muted)]" />
                    <span className="flex-1 text-sm truncate">{menu.name}</span>
                    <span className="text-xs text-[var(--text-muted)]">{menu.count ?? 0} items</span>
                    <button
                      className="opacity-0 group-hover:opacity-100 text-[var(--status-red)] p-0.5 rounded transition-opacity"
                      onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(menu.id); }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Locations */}
          {(locationsQ.data?.length ?? 0) > 0 && (
            <div className="border-t border-[var(--border-subtle)] p-4">
              <p className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-2">Theme Locations</p>
              <div className="space-y-1.5">
                {locationsQ.data!.map((loc) => (
                  <div key={loc.name} className="flex items-center justify-between">
                    <span className="text-xs text-[var(--text-secondary)]">{loc.description || loc.name}</span>
                    {loc.menu ? (
                      <Badge variant="green">{menusQ.data?.find((m) => m.id === loc.menu)?.name ?? "Assigned"}</Badge>
                    ) : (
                      <Badge variant="default">None</Badge>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Menu items panel */}
        <div className="flex-1 overflow-y-auto">
          {!selected ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-[var(--text-muted)] text-sm">Select a menu to view its items</p>
            </div>
          ) : (
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">{selectedMenu?.name}</h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">{itemsQ.data?.length ?? 0} items</p>
                </div>
              </div>
              {itemsQ.isLoading ? (
                <div className="space-y-px border border-[var(--border-subtle)] rounded-xl overflow-hidden">
                  {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-11 w-full rounded-none" />)}
                </div>
              ) : itemsQ.isError ? (
                <p className="text-sm text-[var(--status-red)]">Failed to load menu items</p>
              ) : !itemsQ.data?.length ? (
                <p className="text-sm text-[var(--text-muted)]">This menu has no items</p>
              ) : (
                <div className="border border-[var(--border-subtle)] rounded-xl overflow-hidden">
                  {buildTree(itemsQ.data).map((item) => renderItem(item, itemsQ.data!))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
