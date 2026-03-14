import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSiteStore } from "../../store/sites";
import { wpRequestPaginated } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { SkeletonTable } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { formatRelativeTime, formatCurrency } from "../../lib/utils";
import type { WCCustomer } from "../../types/wordpress";
import { Search, ChevronLeft, ChevronRight, Users, RefreshCw } from "lucide-react";

export function CustomersScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const { toast: _toast } = useToast();

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const PER_PAGE = 20;

  const params: Array<[string, string]> = [
    ["per_page", String(PER_PAGE)],
    ["page", String(page)],
  ];
  if (search) params.push(["search", search]);

  const customersQ = useQuery({
    queryKey: ["wc-customers", site?.id, search, page],
    enabled: !!site,
    queryFn: () =>
      wpRequestPaginated<WCCustomer>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wc/v3/customers",
        queryParams: params,
      }),
    placeholderData: (prev) => prev,
  });

  const total = customersQ.data?.total ?? 0;
  const totalPages = customersQ.data?.totalPages ?? 1;
  const items = customersQ.data?.data ?? [];

  return (
    <AppShell title="Customers">
      <div className="flex flex-col h-full">
        <div className="flex items-center gap-3 px-6 py-4 border-b border-[var(--border-subtle)]">
          <div className="relative flex-1 max-w-sm">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              placeholder="Search customers…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="w-full h-10 pl-10 pr-3 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)]"
            />
          </div>
          <span className="text-sm text-[var(--text-muted)]">{total} customers</span>
        </div>

        <div className="flex-1 overflow-y-auto">
          {customersQ.isLoading ? (
            <SkeletonTable rows={8} cols={5} />
          ) : customersQ.isError ? (
            <div className="p-12 text-center">
              <p className="text-[var(--status-red)] text-base mb-4">Failed to load customers</p>
              <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={() => customersQ.refetch()}>Retry</Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-28">
              <Users size={44} className="text-[var(--text-muted)] mb-4" />
              <p className="text-[var(--text-secondary)] text-base">No customers found</p>
            </div>
          ) : (
            <table className="w-full">
              <thead className="sticky top-0 z-10 bg-[var(--bg-secondary)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Customer</th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Email</th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Location</th>
                  <th className="text-right px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Orders</th>
                  <th className="text-right px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Total Spent</th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Registered</th>
                </tr>
              </thead>
              <tbody>
                {items.map((customer) => (
                  <tr key={customer.id} className="border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-[var(--bg-tertiary)] flex items-center justify-center text-sm font-bold text-[var(--text-muted)]">
                          {customer.first_name?.charAt(0)?.toUpperCase() || customer.email.charAt(0).toUpperCase()}
                        </div>
                        <span className="font-medium text-[var(--text-primary)] text-sm">
                          {customer.first_name} {customer.last_name}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-[var(--text-secondary)] text-sm">{customer.email}</td>
                    <td className="px-5 py-4 text-[var(--text-muted)] text-sm">
                      {[customer.billing?.city, customer.billing?.country].filter(Boolean).join(", ") || "–"}
                    </td>
                    <td className="px-5 py-4 text-right text-[var(--text-secondary)] text-sm">{customer.orders_count}</td>
                    <td className="px-5 py-4 text-right text-[var(--text-primary)] text-sm font-medium">
                      {formatCurrency(Number(customer.total_spent))}
                    </td>
                    <td className="px-5 py-4 text-[var(--text-muted)] text-sm whitespace-nowrap">
                      {customer.date_created ? formatRelativeTime(customer.date_created) : "–"}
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
