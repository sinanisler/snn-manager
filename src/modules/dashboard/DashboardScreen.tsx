import { useQuery } from "@tanstack/react-query";
import { useSiteStore } from "../../store/sites";
import { wpRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Badge, statusToBadgeVariant } from "../../components/ui/Badge";
import { SkeletonTable } from "../../components/ui/Skeleton";
import { formatRelativeTime } from "../../lib/utils";
import type { WPPost, WPComment } from "../../types/wordpress";
import { useNavigate } from "react-router-dom";
import { Plus, FileText, Image, RefreshCw } from "lucide-react";

export function DashboardScreen() {
  const navigate = useNavigate();
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));

  // Queries
  const postsQ = useQuery({
    queryKey: ["posts", site?.id, "published"],
    enabled: !!site,
    queryFn: () =>
      wpRequest<WPPost[]>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/posts",
        queryParams: [["per_page", "5"], ["status", "publish,draft"]],
      }),
  });

  const commentsQ = useQuery({
    queryKey: ["comments", site?.id, "pending"],
    enabled: !!site,
    queryFn: () =>
      wpRequest<WPComment[]>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/comments",
        queryParams: [["per_page", "5"], ["status", "hold"]],
      }),
  });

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

  return (
    <AppShell
      title="Dashboard"
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            icon={<Plus size={14} />}
            onClick={() => navigate("/posts/new")}
          >
            New post
          </Button>
        </div>
      }
    >
      <div className="p-6 flex flex-col gap-6 max-w-5xl">
        {/* Hero row */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">{site.name}</h2>
            <p className="text-sm text-[var(--text-muted)]">{site.url}</p>
          </div>
        </div>

        {/* Quick actions */}
        <div className="flex gap-3">
          <Button variant="outline" size="sm" icon={<Plus size={14} />} onClick={() => navigate("/posts/new")}>
            New Post
          </Button>
          <Button variant="outline" size="sm" icon={<FileText size={14} />} onClick={() => navigate("/pages/new")}>
            New Page
          </Button>
          <Button variant="outline" size="sm" icon={<Image size={14} />} onClick={() => navigate("/media")}>
            Upload Media
          </Button>
        </div>

        {/* Pending comments alert */}
        {(commentsQ.data?.length ?? 0) > 0 && (
          <div
            className="px-4 py-3 rounded-lg border flex items-center justify-between cursor-pointer hover:bg-[var(--status-amber-bg)] transition-colors"
            style={{ background: "var(--status-amber-bg)", borderColor: "color-mix(in srgb, var(--status-amber) 20%, transparent)" }}
            onClick={() => navigate("/comments")}
          >
            <p className="text-sm text-[var(--status-amber)] font-medium">
              {commentsQ.data!.length} comment{commentsQ.data!.length !== 1 ? "s" : ""} pending moderation
            </p>
            <Button variant="ghost" size="sm" className="text-[var(--status-amber)]">Review →</Button>
          </div>
        )}

        {/* Recent posts */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Recent Posts</h3>
            <Button variant="ghost" size="sm" onClick={() => navigate("/posts")}>
              View all →
            </Button>
          </div>

          {postsQ.isLoading ? (
            <SkeletonTable rows={4} cols={4} />
          ) : postsQ.isError ? (
            <ErrorState message="Failed to load posts" onRetry={() => postsQ.refetch()} />
          ) : postsQ.data?.length === 0 ? (
            <EmptyState
              title="No posts yet"
              description="Create your first post to get started."
              action={<Button variant="primary" size="sm" onClick={() => navigate("/posts/new")}>Create post</Button>}
            />
          ) : (
            <div className="border border-[var(--border-subtle)] rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                    <th className="text-left px-4 py-2.5 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Title</th>
                    <th className="text-left px-4 py-2.5 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Status</th>
                    <th className="text-left px-4 py-2.5 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Date</th>
                    <th className="text-right px-4 py-2.5 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {postsQ.data!.map((post) => (
                    <tr
                      key={post.id}
                      className="border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group"
                    >
                      <td className="px-4 py-3">
                        <span className="font-medium text-[var(--text-primary)] truncate block max-w-[300px]">
                          {post.title.rendered || "(no title)"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={statusToBadgeVariant(post.status)}>{post.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-[var(--text-muted)] text-xs">
                        {formatRelativeTime(post.date)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={() => navigate(`/posts/${post.id}/edit`)}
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
    <div className="flex flex-col items-center justify-center py-12 px-4 border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-secondary)]">
      <p className="text-sm font-medium text-[var(--text-primary)] mb-1">{title}</p>
      {description && <p className="text-xs text-[var(--text-muted)] mb-4 text-center">{description}</p>}
      {action}
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-8 px-4 border border-[var(--status-red)] border-opacity-20 rounded-lg bg-[var(--status-red-bg)]">
      <p className="text-sm text-[var(--status-red)]">{message}</p>
      {onRetry && (
        <Button variant="ghost" size="sm" onClick={onRetry} className="mt-2 text-[var(--status-red)]">
          <RefreshCw size={13} /> Retry
        </Button>
      )}
    </div>
  );
}
