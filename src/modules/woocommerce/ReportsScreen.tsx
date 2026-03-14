import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSiteStore } from "../../store/sites";
import { wpRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Skeleton } from "../../components/ui/Skeleton";
import { formatCurrency } from "../../lib/utils";
import type { WCSalesReport } from "../../types/wordpress";
import { RefreshCw, TrendingUp, ShoppingCart, DollarSign, Package } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

type Period = "week" | "month" | "last_month" | "year";

export function ReportsScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const [period, setPeriod] = useState<Period>("month");

  const salesQ = useQuery({
    queryKey: ["wc-reports-sales", site?.id, period],
    enabled: !!site,
    queryFn: () =>
      wpRequest<WCSalesReport[]>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wc/v3/reports/sales",
        queryParams: [["period", period]],
      }),
  });

  const periods: { label: string; value: Period }[] = [
    { label: "This Week", value: "week" },
    { label: "This Month", value: "month" },
    { label: "Last Month", value: "last_month" },
    { label: "This Year", value: "year" },
  ];

  const report = salesQ.data?.[0];

  const statCards = report
    ? [
        { label: "Total Revenue", value: formatCurrency(Number(report.total_sales)), icon: DollarSign, change: null },
        { label: "Net Revenue", value: formatCurrency(Number(report.net_revenue)), icon: TrendingUp, change: null },
        { label: "Orders", value: String(report.total_orders), icon: ShoppingCart, change: null },
        { label: "Items Sold", value: String(report.total_items), icon: Package, change: null },
      ]
    : [];

  // Build chart data from totals_grouped_by_date
  const chartData = report?.totals
    ? Object.entries(report.totals).map(([date, val]) => ({
        date,
        revenue: Number(val.sales ?? 0),
        orders: Number(val.orders ?? 0),
      }))
    : [];

  return (
    <AppShell title="Reports">
      <div className="flex flex-col h-full overflow-y-auto">
        <div className="px-6 pt-5 pb-4 flex items-center gap-2 border-b border-[var(--border-subtle)]">
          {periods.map((p) => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              className={`px-4 py-2.5 rounded-md text-sm transition-colors ${
                period === p.value
                  ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--border-default)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex-1 p-8 space-y-6">
          {salesQ.isLoading ? (
            <div className="grid grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-lg" />)}
            </div>
          ) : salesQ.isError ? (
            <div className="text-center py-12">
              <p className="text-[var(--status-red)] text-base mb-3">Failed to load reports</p>
              <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={() => salesQ.refetch()}>Retry</Button>
            </div>
          ) : (
            <>
              {/* Stats */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {statCards.map((stat) => (
                  <div key={stat.label} className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-secondary)] p-5">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-8 h-8 rounded-md bg-[var(--bg-tertiary)] flex items-center justify-center">
                        <stat.icon size={16} className="text-[var(--text-muted)]" />
                      </div>
                      <span className="text-sm text-[var(--text-muted)]">{stat.label}</span>
                    </div>
                    <p className="text-2xl font-bold text-[var(--text-primary)]">{stat.value}</p>
                  </div>
                ))}
              </div>

              {/* Chart */}
              {chartData.length > 0 && (
                <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-secondary)] p-5">
                  <h3 className="text-base font-medium text-[var(--text-primary)] mb-4">Revenue Over Time</h3>
                  <ResponsiveContainer width="100%" height={220}>
                    <AreaChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                      <defs>
                        <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#fff" stopOpacity={0.2} />
                          <stop offset="95%" stopColor="#fff" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                      <XAxis dataKey="date" tick={{ fontSize: 12, fill: "var(--text-muted)" }} tickLine={false} axisLine={false} />
                      <YAxis tick={{ fontSize: 12, fill: "var(--text-muted)" }} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} />
                      <Tooltip
                        contentStyle={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 8, fontSize: 13 }}
                        formatter={(v: unknown) => [formatCurrency(Number(v ?? 0)), "Revenue"]}
                      />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#fff"
                        strokeWidth={2}
                        fill="url(#colorRevenue)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Summary stats */}
              {report && (
                <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-secondary)] p-5">
                  <h3 className="text-base font-medium text-[var(--text-primary)] mb-4">Summary</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    {[
                      { label: "Refunds", value: formatCurrency(Number(report.refunded_revenue)) },
                      { label: "Coupons", value: formatCurrency(Number(report.total_discount)) },
                      { label: "Shipping", value: formatCurrency(Number(report.total_shipping)) },
                      { label: "Tax", value: formatCurrency(Number(report.total_tax)) },
                      { label: "Customers", value: String(report.total_customers) },
                      { label: "Avg Order Value", value: formatCurrency(Number(report.average_sales)) },
                    ].map((item) => (
                      <div key={item.label}>
                        <p className="text-[var(--text-muted)] mb-0.5">{item.label}</p>
                        <p className="font-medium text-[var(--text-primary)]">{item.value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
