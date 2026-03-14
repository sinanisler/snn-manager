import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSiteStore } from "../../store/sites";
import { wpRequestPaginated, wpRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Badge, statusToBadgeVariant } from "../../components/ui/Badge";
import { SkeletonTable } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { formatCurrency } from "../../lib/utils";
import type { WCProduct } from "../../types/wordpress";
import {
  Search, Trash2, ChevronLeft, ChevronRight, Package, RefreshCw,
} from "lucide-react";

type ProductFilter = "all" | "simple" | "variable" | "grouped" | "external";
type ProductStatus = "any" | "publish" | "draft" | "private";

export function ProductsScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [type, setType] = useState<ProductFilter>("all");
  const [status, setStatus] = useState<ProductStatus>("any");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const PER_PAGE = 20;

  const params: Array<[string, string]> = [
    ["per_page", String(PER_PAGE)],
    ["page", String(page)],
  ];
  if (search) params.push(["search", search]);
  if (type !== "all") params.push(["type", type]);
  if (status !== "any") params.push(["status", status]);

  const productsQ = useQuery({
    queryKey: ["wc-products", site?.id, search, type, status, page],
    enabled: !!site,
    queryFn: () =>
      wpRequestPaginated<WCProduct>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wc/v3/products",
        queryParams: params,
      }),
    placeholderData: (prev) => prev,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      wpRequest({ site: site!, method: "DELETE", endpoint: `wp-json/wc/v3/products/${id}`, queryParams: [["force", "true"]] }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wc-products", site?.id] });
      setSelected(new Set());
      toast({ type: "success", title: "Product deleted" });
    },
    onError: (err: Error) => toast({ type: "error", title: "Delete failed", description: err.message }),
  });

  const typeTabs: { label: string; value: ProductFilter }[] = [
    { label: "All", value: "all" },
    { label: "Simple", value: "simple" },
    { label: "Variable", value: "variable" },
    { label: "Grouped", value: "grouped" },
    { label: "External", value: "external" },
  ];

  const total = productsQ.data?.total ?? 0;
  const totalPages = productsQ.data?.totalPages ?? 1;
  const items = productsQ.data?.data ?? [];

  return (
    <AppShell title="Products">
      <div className="flex flex-col h-full">
        <div className="flex items-center gap-1 px-6 pt-4 border-b border-[var(--border-subtle)]">
          {typeTabs.map((tab) => (
            <button
              key={tab.value}
              onClick={() => { setType(tab.value); setPage(1); }}
              className={`px-3 py-2 text-xs rounded-t-md transition-colors border-b-2 ${
                type === tab.value
                  ? "text-[var(--text-primary)] border-[var(--text-primary)]"
                  : "text-[var(--text-muted)] border-transparent hover:text-[var(--text-primary)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
          <div className="ml-auto pr-2 pb-1">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ProductStatus)}
              className="h-7 px-2 text-xs rounded bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-muted)] focus:outline-none"
            >
              <option value="any">Any status</option>
              <option value="publish">Published</option>
              <option value="draft">Draft</option>
              <option value="private">Private</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-3 px-6 py-3 border-b border-[var(--border-subtle)]">
          <div className="relative flex-1 max-w-xs">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              placeholder="Search products…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="w-full h-8 pl-8 pr-3 rounded-md text-sm bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)]"
            />
          </div>
          <span className="text-xs text-[var(--text-muted)]">{total} products</span>
          {selected.size > 0 && (
            <Button
              variant="danger"
              size="sm"
              icon={<Trash2 size={13} />}
              onClick={() => { selected.forEach((id) => deleteMutation.mutate(id)); setSelected(new Set()); }}
            >
              Delete ({selected.size})
            </Button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto">
          {productsQ.isLoading ? (
            <SkeletonTable rows={8} cols={5} />
          ) : productsQ.isError ? (
            <div className="p-8 text-center">
              <p className="text-[var(--status-red)] text-sm mb-2">Failed to load products</p>
              <Button variant="ghost" size="sm" icon={<RefreshCw size={13} />} onClick={() => productsQ.refetch()}>Retry</Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20">
              <Package size={40} className="text-[var(--text-muted)] mb-3" />
              <p className="text-[var(--text-secondary)] text-sm">No products found</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-[var(--bg-secondary)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="w-10 px-4 py-3">
                    <input type="checkbox" checked={selected.size === items.length && items.length > 0}
                      onChange={() => selected.size === items.length ? setSelected(new Set()) : setSelected(new Set(items.map((p) => p.id)))}
                      className="accent-white cursor-pointer" />
                  </th>
                  <th className="w-12 px-4 py-3"></th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Name</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">SKU</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Price</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Stock</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Status</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((product) => (
                  <tr key={product.id} className={`border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group ${selected.has(product.id) ? "bg-[var(--accent-muted)]" : ""}`}>
                    <td className="px-4 py-3 w-10">
                      <input type="checkbox" checked={selected.has(product.id)}
                        onChange={() => setSelected((prev) => { const n = new Set(prev); n.has(product.id) ? n.delete(product.id) : n.add(product.id); return n; })}
                        className="accent-white cursor-pointer" />
                    </td>
                    <td className="px-4 py-2 w-12">
                      {product.images?.[0] ? (
                        <img src={product.images[0].src} alt={product.name} className="w-9 h-9 rounded object-cover" />
                      ) : (
                        <div className="w-9 h-9 rounded bg-[var(--bg-tertiary)] flex items-center justify-center">
                          <Package size={14} className="text-[var(--text-muted)]" />
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-[var(--text-primary)] text-xs">{product.name}</span>
                      <span className="ml-2 text-[var(--text-muted)] text-xs capitalize">({product.type})</span>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)] text-xs font-mono">{product.sku || "–"}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] text-xs">
                      {product.price ? formatCurrency(Number(product.price)) : "–"}
                    </td>
                    <td className="px-4 py-3">
                      {product.manage_stock ? (
                        <Badge variant={product.stock_status === "instock" ? "green" : product.stock_status === "onbackorder" ? "amber" : "red"}>
                          {product.stock_status === "instock" ? `${product.stock_quantity ?? "In"} stock` : product.stock_status}
                        </Badge>
                      ) : (
                        <Badge variant="default">{product.stock_status}</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={statusToBadgeVariant(product.status)}>
                        {product.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button variant="ghost" size="sm" onClick={() => deleteMutation.mutate(product.id)} className="text-[var(--status-red)]">
                          <Trash2 size={13} />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] shrink-0">
            <span className="text-xs text-[var(--text-muted)]">Page {page} of {totalPages}</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} icon={<ChevronLeft size={14} />}>Previous</Button>
              <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>Next <ChevronRight size={14} /></Button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
