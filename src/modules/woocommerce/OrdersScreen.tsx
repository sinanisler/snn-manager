import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSiteStore } from "../../store/sites";
import { wpRequestPaginated, wpRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { SkeletonTable } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { formatRelativeTime, formatCurrency } from "../../lib/utils";
import type { WCOrder, WCOrderStatus } from "../../types/wordpress";
import { Search, Eye, ChevronLeft, ChevronRight, ShoppingCart, RefreshCw, X } from "lucide-react";

type OrderStatus = "all" | "pending" | "processing" | "on-hold" | "completed" | "cancelled" | "refunded" | "failed";

const ORDER_STATUS_VARIANT: Record<string, "green" | "blue" | "amber" | "red" | "default"> = {
  completed: "green",
  processing: "blue",
  "on-hold": "amber",
  cancelled: "red",
  failed: "red",
  refunded: "default",
  pending: "amber",
};

export function OrdersScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<OrderStatus>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<WCOrder | null>(null);
  const PER_PAGE = 20;

  const params: Array<[string, string]> = [
    ["per_page", String(PER_PAGE)],
    ["page", String(page)],
  ];
  if (statusFilter !== "all") params.push(["status", statusFilter]);
  if (search) params.push(["search", search]);

  const ordersQ = useQuery({
    queryKey: ["wc-orders", site?.id, statusFilter, search, page],
    enabled: !!site,
    queryFn: () =>
      wpRequestPaginated<WCOrder>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wc/v3/orders",
        queryParams: params,
      }),
    placeholderData: (prev) => prev,
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      wpRequest({ site: site!, method: "PUT", endpoint: `wp-json/wc/v3/orders/${id}`, body: { status } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wc-orders", site?.id] });
      toast({ type: "success", title: "Order updated" });
    },
    onError: (err: Error) => toast({ type: "error", title: "Update failed", description: err.message }),
  });

  const statusTabs: { label: string; value: OrderStatus }[] = [
    { label: "All", value: "all" },
    { label: "Pending", value: "pending" },
    { label: "Processing", value: "processing" },
    { label: "On-Hold", value: "on-hold" },
    { label: "Completed", value: "completed" },
    { label: "Cancelled", value: "cancelled" },
    { label: "Refunded", value: "refunded" },
  ];

  const total = ordersQ.data?.total ?? 0;
  const totalPages = ordersQ.data?.totalPages ?? 1;
  const items = ordersQ.data?.data ?? [];

  return (
    <AppShell title="Orders">
      <div className="flex h-full overflow-hidden">
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex items-center gap-1 px-6 pt-4 border-b border-[var(--border-subtle)] overflow-x-auto">
            {statusTabs.map((tab) => (
              <button
                key={tab.value}
                onClick={() => { setStatusFilter(tab.value); setPage(1); }}
                className={`px-3 py-2 text-xs whitespace-nowrap rounded-t-md transition-colors border-b-2 ${
                  statusFilter === tab.value
                    ? "text-[var(--text-primary)] border-[var(--text-primary)]"
                    : "text-[var(--text-muted)] border-transparent hover:text-[var(--text-primary)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 px-6 py-3 border-b border-[var(--border-subtle)]">
            <div className="relative flex-1 max-w-xs">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                placeholder="Search orders, customer…"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                className="w-full h-8 pl-8 pr-3 rounded-md text-sm bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)]"
              />
            </div>
            <span className="text-xs text-[var(--text-muted)]">{total} orders</span>
          </div>

          <div className="flex-1 overflow-y-auto">
            {ordersQ.isLoading ? (
              <SkeletonTable rows={8} cols={6} />
            ) : ordersQ.isError ? (
              <div className="p-8 text-center">
                <p className="text-[var(--status-red)] text-sm mb-2">Failed to load orders</p>
                <Button variant="ghost" size="sm" icon={<RefreshCw size={13} />} onClick={() => ordersQ.refetch()}>Retry</Button>
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20">
                <ShoppingCart size={40} className="text-[var(--text-muted)] mb-3" />
                <p className="text-[var(--text-secondary)] text-sm">No orders found</p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-[var(--bg-secondary)]">
                  <tr className="border-b border-[var(--border-subtle)]">
                    <th className="text-left px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Order</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Customer</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Status</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Total</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Items</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Date</th>
                    <th className="text-right px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((order) => (
                    <tr key={order.id} className="border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group">
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs text-[var(--text-primary)] font-medium">#{order.number}</span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs text-[var(--text-primary)]">
                          {order.billing.first_name} {order.billing.last_name}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">{order.billing.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={ORDER_STATUS_VARIANT[order.status] ?? "default"}>{order.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-[var(--text-primary)] text-xs font-medium">
                        {formatCurrency(Number(order.total))} {order.currency}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-muted)] text-xs">{order.line_items.length}</td>
                      <td className="px-4 py-3 text-[var(--text-muted)] text-xs whitespace-nowrap">
                        {formatRelativeTime(order.date_created)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button variant="ghost" size="sm" icon={<Eye size={13} />} onClick={() => setDetail(order)}>View</Button>
                          {order.status === "processing" && (
                            <Button variant="ghost" size="sm" onClick={() => updateStatusMutation.mutate({ id: order.id, status: "completed" })}>
                              Complete
                            </Button>
                          )}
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

        {/* Order detail panel */}
        {detail && (
          <div className="w-80 shrink-0 border-l border-[var(--border-subtle)] overflow-y-auto bg-[var(--bg-secondary)] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Order #{detail.number}</h3>
              <button onClick={() => setDetail(null)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"><X size={14} /></button>
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between"><span className="text-[var(--text-muted)]">Status</span><Badge variant={ORDER_STATUS_VARIANT[detail.status] ?? "default"}>{detail.status}</Badge></div>
              <div className="flex justify-between"><span className="text-[var(--text-muted)]">Date</span><span className="text-[var(--text-secondary)]">{formatRelativeTime(detail.date_created)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--text-muted)]">Payment</span><span className="text-[var(--text-secondary)]">{detail.payment_method_title || "–"}</span></div>
            </div>

            <div>
              <p className="text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide mb-2">Customer</p>
              <p className="text-xs text-[var(--text-primary)]">{detail.billing.first_name} {detail.billing.last_name}</p>
              <p className="text-xs text-[var(--text-muted)]">{detail.billing.email}</p>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {detail.billing.address_1}, {detail.billing.city}, {detail.billing.country}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide mb-2">Items</p>
              <div className="space-y-2">
                {detail.line_items.map((item) => (
                  <div key={item.id} className="flex justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">{item.name} × {item.quantity}</span>
                    <span className="text-[var(--text-primary)]">{formatCurrency(Number(item.total))}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--border-subtle)]">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-[var(--text-primary)]">Total</span>
                <span className="text-[var(--text-primary)]">{formatCurrency(Number(detail.total))} {detail.currency}</span>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide mb-1">Change Status</p>
              {["pending", "processing", "on-hold", "completed", "cancelled"].map((s) => (
                <Button
                  key={s}
                  variant={detail.status === s ? "primary" : "ghost"}
                  size="sm"
                  className="w-full justify-start"
                  onClick={() => { updateStatusMutation.mutate({ id: detail.id, status: s }); setDetail({ ...detail, status: s as WCOrderStatus }); }}
                >
                  {s}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
