import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSiteStore } from "../../store/sites";
import { wpRequestPaginated, wpRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { SkeletonTable } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { formatRelativeTime } from "../../lib/utils";
import type { WCCoupon } from "../../types/wordpress";
import { Search, Trash2, ChevronLeft, ChevronRight, Tag, RefreshCw } from "lucide-react";

export function CouponsScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const PER_PAGE = 20;

  const params: Array<[string, string]> = [
    ["per_page", String(PER_PAGE)],
    ["page", String(page)],
  ];
  if (search) params.push(["search", search]);

  const couponsQ = useQuery({
    queryKey: ["wc-coupons", site?.id, search, page],
    enabled: !!site,
    queryFn: () =>
      wpRequestPaginated<WCCoupon>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wc/v3/coupons",
        queryParams: params,
      }),
    placeholderData: (prev) => prev,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      wpRequest({ site: site!, method: "DELETE", endpoint: `wp-json/wc/v3/coupons/${id}`, queryParams: [["force", "true"]] }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wc-coupons", site?.id] });
      setSelected(new Set());
      toast({ type: "success", title: "Coupon deleted" });
    },
    onError: (err: Error) => toast({ type: "error", title: "Delete failed", description: err.message }),
  });

  const total = couponsQ.data?.total ?? 0;
  const totalPages = couponsQ.data?.totalPages ?? 1;
  const items = couponsQ.data?.data ?? [];

  function discountType(type: string) {
    return type === "percent" ? "%" : type === "fixed_cart" ? "Fixed" : type === "fixed_product" ? "Product" : type;
  }

  function discountBadge(type: string): "green" | "blue" | "amber" | "default" {
    return type === "percent" ? "green" : type === "fixed_cart" ? "blue" : "amber";
  }

  return (
    <AppShell title="Coupons">
      <div className="flex flex-col h-full">
        <div className="flex items-center gap-3 px-6 py-4 border-b border-[var(--border-subtle)]">
          <div className="relative flex-1 max-w-sm">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              placeholder="Search coupons…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="w-full h-10 pl-10 pr-3 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)]"
            />
          </div>
          <span className="text-sm text-[var(--text-muted)]">{total} coupons</span>
          {selected.size > 0 && (
            <Button
              variant="danger"
              size="sm"
              icon={<Trash2 size={14} />}
              onClick={() => { selected.forEach((id) => deleteMutation.mutate(id)); setSelected(new Set()); }}
            >
              Delete ({selected.size})
            </Button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto">
          {couponsQ.isLoading ? (
            <SkeletonTable rows={8} cols={5} />
          ) : couponsQ.isError ? (
            <div className="p-12 text-center">
              <p className="text-[var(--status-red)] text-base mb-4">Failed to load coupons</p>
              <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={() => couponsQ.refetch()}>Retry</Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-28">
              <Tag size={44} className="text-[var(--text-muted)] mb-4" />
              <p className="text-[var(--text-secondary)] text-base">No coupons found</p>
            </div>
          ) : (
            <table className="w-full">
              <thead className="sticky top-0 z-10 bg-[var(--bg-secondary)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="w-12 px-5 py-4">
                    <input type="checkbox" checked={selected.size === items.length && items.length > 0}
                      onChange={() => selected.size === items.length ? setSelected(new Set()) : setSelected(new Set(items.map((c) => c.id)))}
                      className="w-4 h-4 accent-white cursor-pointer" />
                  </th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Code</th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Discount</th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Type</th>
                  <th className="text-right px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Usage</th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Expires</th>
                  <th className="text-right px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((coupon) => (
                  <tr key={coupon.id} className={`border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group ${selected.has(coupon.id) ? "bg-[var(--accent-muted)]" : ""}`}>
                    <td className="px-5 py-4 w-12">
                      <input type="checkbox" checked={selected.has(coupon.id)}
                        onChange={() => setSelected((prev) => { const n = new Set(prev); n.has(coupon.id) ? n.delete(coupon.id) : n.add(coupon.id); return n; })}
                        className="w-4 h-4 accent-white cursor-pointer" />
                    </td>
                    <td className="px-5 py-4">
                      <span className="font-mono font-bold text-sm text-[var(--text-primary)] uppercase">{coupon.code}</span>
                    </td>
                    <td className="px-5 py-4 text-[var(--text-secondary)] text-sm font-medium">
                      {coupon.discount_type === "percent" ? `${coupon.amount}%` : `$${coupon.amount}`}
                    </td>
                    <td className="px-5 py-4">
                      <Badge variant={discountBadge(coupon.discount_type)}>{discountType(coupon.discount_type)}</Badge>
                    </td>
                    <td className="px-5 py-4 text-right text-[var(--text-muted)] text-sm">
                      {coupon.usage_count}{coupon.usage_limit ? ` / ${coupon.usage_limit}` : ""}
                    </td>
                    <td className="px-5 py-4 text-[var(--text-muted)] text-sm">
                      {coupon.date_expires ? formatRelativeTime(coupon.date_expires) : "Never"}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button variant="ghost" size="sm" onClick={() => deleteMutation.mutate(coupon.id)} className="text-[var(--status-red)]">
                          <Trash2 size={14} />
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
          <div className="flex items-center justify-between px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] shrink-0">
            <span className="text-sm text-[var(--text-muted)]">Page {page} of {totalPages}</span>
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
