import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSiteStore } from "../../store/sites";
import { useUiStore } from "../../store/ui";
import { wpRequest, wpRequestPaginated } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Badge, statusToBadgeVariant } from "../../components/ui/Badge";
import { SkeletonTable } from "../../components/ui/Skeleton";
import { formatRelativeTime } from "../../lib/utils";
import type { WPPost, WPComment, WPMedia, WPUser } from "../../types/wordpress";
import type { SiteHealthTestResult } from "../../types/wordpress";
import { useNavigate } from "react-router-dom";
import {
  Plus, FileText, Image, RefreshCw, Users, MessageSquare,
  LayoutDashboard, BarChart2, Eye, EyeOff, CheckCircle2,
  AlertTriangle, XCircle, Info, Shield, Loader2,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from "recharts";

// ── helpers ────────────────────────────────────────────────────────────────

function sixMonthsAgo(): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 5);
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function getMonthKey(dateStr: string): string {
  const d = new Date(dateStr);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function getLast6MonthKeys(): string[] {
  const keys: string[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return keys;
}

function formatMonthLabel(key: string): string {
  const [y, m] = key.split("-");
  return new Date(Number(y), Number(m) - 1, 1).toLocaleString("default", { month: "short" });
}

// ── Widget toggle button ───────────────────────────────────────────────────

function WidgetToggle({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-md border transition-colors ${
        on
          ? "border-[var(--border-default)] text-[var(--text-secondary)] bg-[var(--bg-tertiary)]"
          : "border-[var(--border-subtle)] text-[var(--text-muted)] bg-transparent opacity-60"
      }`}
    >
      {on ? <Eye size={11} /> : <EyeOff size={11} />}
      {label}
    </button>
  );
}

// ── Stat card ─────────────────────────────────────────────────────────────

function StatCard({
  label, value, icon, loading, onClick,
}: {
  label: string; value: number | undefined; icon: React.ReactNode;
  loading: boolean; onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={!onClick}
      className="flex-1 min-w-0 flex items-center gap-4 px-5 py-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-left hover:bg-[var(--bg-hover)] transition-colors disabled:cursor-default"
    >
      <div className="shrink-0 text-[var(--text-muted)]">{icon}</div>
      <div className="min-w-0">
        <div className="text-2xl font-bold text-[var(--text-primary)] leading-none">
          {loading ? <span className="text-[var(--text-muted)]">—</span> : (value ?? "—")}
        </div>
        <div className="text-xs text-[var(--text-muted)] mt-1 uppercase tracking-wider">{label}</div>
      </div>
    </button>
  );
}

// ── Main screen ────────────────────────────────────────────────────────────

export function DashboardScreen() {
  const navigate = useNavigate();
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const capsMap = useSiteStore((s) => s.capabilities);
  const { dashboardWidgets, setDashboardWidget } = useUiStore();

  const caps = site ? capsMap[site.id] : undefined;
  const publicCpts = useMemo(
    () => (caps?.customPostTypes ?? []).filter((cpt) => cpt.rest_base),
    [caps]
  );

  // ── Stats (cheap: per_page=1 just for X-WP-Total) ──
  const postsStatQ = useQuery({
    queryKey: ["stat-posts", site?.id],
    enabled: !!site && dashboardWidgets.stats,
    queryFn: () => wpRequestPaginated<WPPost>({ site: site!, method: "GET", endpoint: "wp-json/wp/v2/posts", queryParams: [["per_page", "1"], ["status", "publish"]] }),
  });
  const pagesStatQ = useQuery({
    queryKey: ["stat-pages", site?.id],
    enabled: !!site && dashboardWidgets.stats,
    queryFn: () => wpRequestPaginated<WPPost>({ site: site!, method: "GET", endpoint: "wp-json/wp/v2/pages", queryParams: [["per_page", "1"]] }),
  });
  const mediaStatQ = useQuery({
    queryKey: ["stat-media", site?.id],
    enabled: !!site && dashboardWidgets.stats,
    queryFn: () => wpRequestPaginated<WPMedia>({ site: site!, method: "GET", endpoint: "wp-json/wp/v2/media", queryParams: [["per_page", "1"]] }),
  });
  const commentsStatQ = useQuery({
    queryKey: ["stat-comments", site?.id],
    enabled: !!site && dashboardWidgets.stats,
    queryFn: () => wpRequestPaginated<WPComment>({ site: site!, method: "GET", endpoint: "wp-json/wp/v2/comments", queryParams: [["per_page", "1"]] }),
  });
  const usersStatQ = useQuery({
    queryKey: ["stat-users", site?.id],
    enabled: !!site && dashboardWidgets.stats,
    queryFn: () => wpRequestPaginated<WPUser>({ site: site!, method: "GET", endpoint: "wp-json/wp/v2/users", queryParams: [["per_page", "1"]] }),
  });

  // ── Activity chart (last 6 months: posts + pages + CPTs) ──
  const activityQ = useQuery({
    queryKey: ["activity", site?.id, publicCpts.map((c) => c.rest_base).join(",")],
    enabled: !!site && dashboardWidgets.activityChart,
    queryFn: async () => {
      const after = sixMonthsAgo();
      const params: [string, string][] = [["per_page", "100"], ["status", "publish"], ["after", after], ["_fields", "id,date,type"]];
      const results = await Promise.allSettled([
        wpRequest<WPPost[]>({ site: site!, method: "GET", endpoint: "wp-json/wp/v2/posts", queryParams: params }),
        wpRequest<WPPost[]>({ site: site!, method: "GET", endpoint: "wp-json/wp/v2/pages", queryParams: [["per_page", "100"], ["after", after], ["_fields", "id,date,type"]] }),
        ...publicCpts.map((cpt) =>
          wpRequest<WPPost[]>({ site: site!, method: "GET", endpoint: `wp-json/wp/v2/${cpt.rest_base}`, queryParams: params })
        ),
      ]);
      return results.flatMap((r) => (r.status === "fulfilled" && Array.isArray(r.value) ? r.value : [])).filter(Boolean);
    },
  });

  const chartData = useMemo(() => {
    const monthKeys = getLast6MonthKeys();
    const counts: Record<string, number> = {};
    monthKeys.forEach((k) => (counts[k] = 0));
    (activityQ.data ?? []).forEach((p) => {
      if (!p?.date) return;
      const k = getMonthKey(p.date);
      if (k in counts) counts[k]++;
    });
    return monthKeys.map((k) => ({ month: formatMonthLabel(k), items: counts[k] }));
  }, [activityQ.data]);

  // ── Recent content (posts + pages + CPTs) ──
  const recentQ = useQuery({
    queryKey: ["recent-content", site?.id, publicCpts.map((c) => c.rest_base).join(",")],
    enabled: !!site && dashboardWidgets.recentPosts,
    queryFn: async () => {
      const params: [string, string][] = [["per_page", "8"], ["status", "publish,draft,pending,private"]];
      const results = await Promise.allSettled([
        wpRequest<WPPost[]>({ site: site!, method: "GET", endpoint: "wp-json/wp/v2/posts", queryParams: params }),
        wpRequest<WPPost[]>({ site: site!, method: "GET", endpoint: "wp-json/wp/v2/pages", queryParams: [["per_page", "8"]] }),
        ...publicCpts.map((cpt) =>
          wpRequest<WPPost[]>({ site: site!, method: "GET", endpoint: `wp-json/wp/v2/${cpt.rest_base}`, queryParams: params })
        ),
      ]);
      const allItems = results.flatMap((r) => (r.status === "fulfilled" && Array.isArray(r.value) ? r.value : [])).filter(Boolean);
      return allItems
        .filter((p) => !!p?.date)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 10);
    },
  });

  // ── Site health ──
  const siteHealthQ = useQuery({
    queryKey: ["site-health", site?.id],
    enabled: !!site && dashboardWidgets.siteHealth,
    queryFn: async () => {
      const endpoints = [
        "wp-json/wp-site-health/v1/tests/background-updates",
        "wp-json/wp-site-health/v1/tests/loopback-requests",
        "wp-json/wp-site-health/v1/tests/https-status",
        "wp-json/wp-site-health/v1/tests/dotorg-communication",
        "wp-json/wp-site-health/v1/tests/authorization-header",
        "wp-json/wp-site-health/v1/tests/page-cache",
      ];
      const results = await Promise.allSettled(
        endpoints.map((ep) => wpRequest<SiteHealthTestResult>({ site: site!, method: "GET", endpoint: ep }))
      );
      return results.flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : []));
    },
  });

  // ── Pending comments ──
  const commentsQ = useQuery({
    queryKey: ["comments", site?.id, "pending"],
    enabled: !!site && dashboardWidgets.pendingComments,
    queryFn: () =>
      wpRequest<WPComment[]>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/comments",
        queryParams: [["per_page", "5"], ["status", "hold"]],
      }),
  });

  function getEditPath(post: WPPost): string {
    if (post.type === "page") return `/pages/${post.id}/edit`;
    return `/posts/${post.id}/edit`;
  }

  function getTypeBadge(post: WPPost) {
    const type = post.type ?? "post";
    const label = type.charAt(0).toUpperCase() + type.slice(1);
    return <Badge variant="default">{label}</Badge>;
  }

  if (!site) {
    return (
      <AppShell title="Dashboard">
        <div className="flex items-center justify-center h-full">
          <div className="text-center">
            <p className="text-[var(--text-secondary)] mb-4">No site selected</p>
            <Button variant="primary" onClick={() => navigate("/onboarding/url")}>
              Connect a site
            </Button>
          </div>
        </div>
      </AppShell>
    );
  }

  const goodCount = siteHealthQ.data?.filter((t) => t.status === "good").length ?? 0;
  const warnCount = siteHealthQ.data?.filter((t) => t.status === "recommended").length ?? 0;
  const critCount = siteHealthQ.data?.filter((t) => t.status === "critical").length ?? 0;

  return (
    <AppShell
      title="Dashboard"
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          {/* Widget toggles */}
          <div className="flex items-center gap-1.5 mr-2">
            <WidgetToggle label="Stats" on={dashboardWidgets.stats} onToggle={() => setDashboardWidget("stats", !dashboardWidgets.stats)} />
            <WidgetToggle label="Chart" on={dashboardWidgets.activityChart} onToggle={() => setDashboardWidget("activityChart", !dashboardWidgets.activityChart)} />
            <WidgetToggle label="Content" on={dashboardWidgets.recentPosts} onToggle={() => setDashboardWidget("recentPosts", !dashboardWidgets.recentPosts)} />
            <WidgetToggle label="Comments" on={dashboardWidgets.pendingComments} onToggle={() => setDashboardWidget("pendingComments", !dashboardWidgets.pendingComments)} />
            <WidgetToggle label="Health" on={dashboardWidgets.siteHealth} onToggle={() => setDashboardWidget("siteHealth", !dashboardWidgets.siteHealth)} />
          </div>
          <Button variant="primary" size="sm" icon={<Plus size={14} />} onClick={() => navigate("/posts/new")}>
            New post
          </Button>
        </div>
      }
    >
      <div className="overflow-y-auto h-full">
        <div className="p-8 flex flex-col gap-8 max-w-6xl">
          {/* Site hero */}
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-xl font-semibold text-[var(--text-primary)]">{site.name}</h2>
              <p className="text-sm text-[var(--text-muted)] mt-0.5">{site.url}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" icon={<Plus size={14} />} onClick={() => navigate("/posts/new")}>New Post</Button>
              <Button variant="outline" size="sm" icon={<FileText size={14} />} onClick={() => navigate("/pages/new")}>New Page</Button>
              <Button variant="outline" size="sm" icon={<Image size={14} />} onClick={() => navigate("/media")}>Upload</Button>
            </div>
          </div>

          {/* Stats widget */}
          {dashboardWidgets.stats && (
            <section>
              <div className="flex items-center gap-2 mb-3">
                <LayoutDashboard size={15} className="text-[var(--text-muted)]" />
                <h3 className="text-sm font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Overview</h3>
              </div>
              <div className="flex gap-3 flex-wrap">
                <StatCard label="Published Posts" value={postsStatQ.data?.total} loading={postsStatQ.isLoading} icon={<FileText size={20} />} onClick={() => navigate("/posts")} />
                <StatCard label="Pages" value={pagesStatQ.data?.total} loading={pagesStatQ.isLoading} icon={<FileText size={20} />} onClick={() => navigate("/pages")} />
                <StatCard label="Media Files" value={mediaStatQ.data?.total} loading={mediaStatQ.isLoading} icon={<Image size={20} />} onClick={() => navigate("/media")} />
                <StatCard label="Comments" value={commentsStatQ.data?.total} loading={commentsStatQ.isLoading} icon={<MessageSquare size={20} />} onClick={() => navigate("/comments")} />
                <StatCard label="Users" value={usersStatQ.data?.total} loading={usersStatQ.isLoading} icon={<Users size={20} />} onClick={() => navigate("/users")} />
              </div>
            </section>
          )}

          {/* Activity chart widget */}
          {dashboardWidgets.activityChart && (
            <section>
              <div className="flex items-center gap-2 mb-3">
                <BarChart2 size={15} className="text-[var(--text-muted)]" />
                <h3 className="text-sm font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Publishing Activity</h3>
                <span className="text-xs text-[var(--text-muted)] ml-auto">Last 6 months · All content types</span>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5">
                {activityQ.isLoading ? (
                  <div className="h-48 flex items-center justify-center">
                    <span className="text-sm text-[var(--text-muted)] animate-pulse">Loading chart…</span>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={200}>
                    <AreaChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="postGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--text-primary)" stopOpacity={0.15} />
                          <stop offset="95%" stopColor="var(--text-primary)" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                      <XAxis
                        dataKey="month"
                        tick={{ fill: "var(--text-muted)", fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: "var(--text-muted)", fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          background: "var(--bg-elevated)",
                          border: "1px solid var(--border-default)",
                          borderRadius: "8px",
                          color: "var(--text-primary)",
                          fontSize: 13,
                        }}
                        cursor={{ stroke: "var(--border-default)", strokeWidth: 1 }}
                        formatter={(v: unknown) => [String(v), "Items published"]}
                      />
                      <Area
                        type="monotone"
                        dataKey="items"
                        stroke="var(--text-primary)"
                        strokeWidth={2}
                        fill="url(#postGradient)"
                        dot={{ fill: "var(--text-primary)", r: 3 }}
                        activeDot={{ r: 5 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>
          )}

          {/* Pending comments widget */}
          {dashboardWidgets.pendingComments && (commentsQ.data?.length ?? 0) > 0 && (
            <div
              className="px-5 py-4 rounded-xl border flex items-center justify-between cursor-pointer transition-colors"
              style={{
                background: "var(--status-amber-bg)",
                borderColor: "color-mix(in srgb, var(--status-amber) 30%, transparent)",
              }}
              onClick={() => navigate("/comments")}
            >
              <div className="flex items-center gap-3">
                <MessageSquare size={18} className="text-[var(--status-amber)] shrink-0" />
                <p className="text-sm text-[var(--status-amber)] font-medium">
                  {commentsQ.data!.length} comment{commentsQ.data!.length !== 1 ? "s" : ""} pending moderation
                </p>
              </div>
              <Button variant="ghost" size="sm" className="text-[var(--status-amber)] shrink-0">
                Review →
              </Button>
            </div>
          )}

          {/* Recent content widget */}
          {dashboardWidgets.recentPosts && (
            <section>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <FileText size={15} className="text-[var(--text-muted)]" />
                  <h3 className="text-sm font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Recent Content</h3>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate("/posts")}>View all →</Button>
              </div>
              {recentQ.isLoading ? (
                <SkeletonTable rows={4} cols={5} />
              ) : recentQ.isError ? (
                <ErrorState message="Failed to load content" onRetry={() => recentQ.refetch()} />
              ) : !recentQ.data?.length ? (
                <EmptyState
                  title="No content yet"
                  description="Create your first post or page to get started."
                  action={<Button variant="primary" size="sm" onClick={() => navigate("/posts/new")}>Create post</Button>}
                />
              ) : (
                <div className="border border-[var(--border-subtle)] rounded-xl overflow-hidden">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                        <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Title</th>
                        <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Type</th>
                        <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Status</th>
                        <th className="text-left px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Date</th>
                        <th className="text-right px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentQ.data.map((post) => (
                        <tr
                          key={`${post.type}-${post.id}`}
                          className="border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group"
                        >
                          <td className="px-5 py-4">
                            <span className="font-medium text-[var(--text-primary)] truncate block max-w-[280px]">
                              {post.title.rendered || "(no title)"}
                            </span>
                          </td>
                          <td className="px-5 py-4">{getTypeBadge(post)}</td>
                          <td className="px-5 py-4">
                            <Badge variant={statusToBadgeVariant(post.status)}>{post.status}</Badge>
                          </td>
                          <td className="px-5 py-4 text-[var(--text-muted)] text-sm">{formatRelativeTime(post.date)}</td>
                          <td className="px-5 py-4 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="opacity-0 group-hover:opacity-100 transition-opacity"
                              onClick={() => navigate(getEditPath(post))}
                            >
                              Edit
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Site health widget */}
          {dashboardWidgets.siteHealth && (
            <section>
              <div className="flex items-center gap-2 mb-3">
                <Shield size={15} className="text-[var(--text-muted)]" />
                <h3 className="text-sm font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Site Health</h3>
                {siteHealthQ.isLoading && <Loader2 size={13} className="animate-spin text-[var(--text-muted)] ml-1" />}
                <Button variant="ghost" size="sm" className="ml-auto" onClick={() => siteHealthQ.refetch()}>
                  <RefreshCw size={13} />
                </Button>
              </div>
              {siteHealthQ.isLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[...Array(6)].map((_, i) => <div key={i} className="h-16 rounded-xl bg-[var(--bg-secondary)] animate-pulse" />)}
                </div>
              ) : siteHealthQ.isError ? (
                <ErrorState message="Site health API not available" onRetry={() => siteHealthQ.refetch()} />
              ) : !siteHealthQ.data?.length ? (
                <p className="text-sm text-[var(--text-muted)]">No health data available.</p>
              ) : (
                <>
                  <div className="flex gap-3 mb-4">
                    <span className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                      <CheckCircle2 size={13} className="text-[var(--status-green)]" />
                      <span className="text-[var(--status-green)] font-medium">{goodCount} Good</span>
                    </span>
                    {warnCount > 0 && (
                      <span className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                        <AlertTriangle size={13} className="text-[var(--status-amber)]" />
                        <span className="text-[var(--status-amber)] font-medium">{warnCount} Recommended</span>
                      </span>
                    )}
                    {critCount > 0 && (
                      <span className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                        <XCircle size={13} className="text-[var(--status-red)]" />
                        <span className="text-[var(--status-red)] font-medium">{critCount} Critical</span>
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {siteHealthQ.data.map((test, i) => {
                      const icon =
                        test.status === "good" ? <CheckCircle2 size={15} className="text-[var(--status-green)] shrink-0" />
                        : test.status === "critical" ? <XCircle size={15} className="text-[var(--status-red)] shrink-0" />
                        : test.status === "recommended" ? <AlertTriangle size={15} className="text-[var(--status-amber)] shrink-0" />
                        : <Info size={15} className="text-[var(--status-blue)] shrink-0" />;
                      return (
                        <div key={i} className="flex items-start gap-3 px-4 py-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                          {icon}
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[var(--text-primary)] leading-snug">{test.label ?? test.test}</p>
                            {test.description && (
                              <p className="text-xs text-[var(--text-muted)] mt-0.5 line-clamp-2" dangerouslySetInnerHTML={{ __html: test.description }} />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          )}
        </div>
      </div>
    </AppShell>
  );
}

function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-4 border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-secondary)]">
      <p className="text-base font-medium text-[var(--text-primary)] mb-1.5">{title}</p>
      {description && <p className="text-sm text-[var(--text-muted)] mb-5 text-center">{description}</p>}
      {action}
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 px-4 border border-[var(--status-red)] border-opacity-20 rounded-lg bg-[var(--status-red-bg)]">
      <p className="text-base text-[var(--status-red)]">{message}</p>
      {onRetry && (
        <Button variant="ghost" size="sm" onClick={onRetry} className="mt-3 text-[var(--status-red)]">
          <RefreshCw size={14} /> Retry
        </Button>
      )}
    </div>
  );
}
