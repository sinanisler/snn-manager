import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useSiteStore } from "../../store/sites";
import { wpRequest, wpRequestPaginated } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Badge, statusToBadgeVariant } from "../../components/ui/Badge";
import { SkeletonTable } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { formatRelativeTime } from "../../lib/utils";
import type { WPPost, WPPostStatus } from "../../types/wordpress";
import {
  Plus,
  Trash2,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";

type StatusFilter = "all" | WPPostStatus;

interface PostsScreenProps {
  postType?: string;
  restBase?: string;
  cptLabel?: string;
}

export function PostsScreen({ postType = "post", restBase, cptLabel }: PostsScreenProps) {
  const navigate = useNavigate();
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const PER_PAGE = 20;
  // Resolve endpoint: use explicit restBase for CPTs, fallback to built-in logic
  const endpoint = restBase
    ? `wp-json/wp/v2/${restBase}`
    : postType === "page"
    ? "wp-json/wp/v2/pages"
    : "wp-json/wp/v2/posts";

  const queryParams: Array<[string, string]> = [
    ["per_page", String(PER_PAGE)],
    ["page", String(page)],
    ["_fields", "id,title,status,author,date,modified,categories,tags,type"],
  ];
  if (statusFilter !== "all") queryParams.push(["status", statusFilter]);
  else queryParams.push(["status", "publish,draft,pending,private,future,trash"]);
  if (search) queryParams.push(["search", search]);

  const postsQ = useQuery({
    queryKey: [postType + "s", site?.id, statusFilter, search, page],
    enabled: !!site,
    queryFn: () =>
      wpRequestPaginated<WPPost>({
        site: site!,
        method: "GET",
        endpoint,
        queryParams,
      }),
    placeholderData: (prev) => prev,
  });

  const deleteMutation = useMutation({
    mutationFn: (postId: number) =>
      wpRequest({ site: site!, method: "DELETE", endpoint: `${endpoint}/${postId}` }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [postType + "s", site?.id] });
      toast({ type: "success", title: "Moved to trash" });
    },
    onError: (err: Error) => toast({ type: "error", title: "Delete failed", description: err.message }),
  });

  const statusTabs: { label: string; value: StatusFilter }[] = [
    { label: "All", value: "all" },
    { label: "Published", value: "publish" },
    { label: "Draft", value: "draft" },
    { label: "Scheduled", value: "future" },
    { label: "Pending", value: "pending" },
    { label: "Trash", value: "trash" },
  ];

  const totalPages = postsQ.data?.totalPages ?? 1;
  const total = postsQ.data?.total ?? 0;

  function toggleSelect(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleAll() {
    const posts = postsQ.data?.data ?? [];
    if (selected.size === posts.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(posts.map((p) => p.id)));
    }
  }

  const isCpt = restBase !== undefined;
  const baseRoute = isCpt ? `/cpt/${postType}` : postType === "page" ? "/pages" : "/posts";
  const title = cptLabel ?? (postType === "page" ? "Pages" : "Posts");

  return (
    <AppShell
      title={title}
      actions={
        <Button
          variant="primary"
          size="sm"
          icon={<Plus size={14} />}
          onClick={() => navigate(`${baseRoute}/new`)}
        >
          New {cptLabel ?? postType}
        </Button>
      }
    >
      <div className="flex flex-col h-full">
        {/* Status tabs */}
        <div className="flex items-center gap-1 px-6 pt-5 pb-0 border-b border-[var(--border-subtle)]">
          {statusTabs.map((tab) => (
            <button
              key={tab.value}
              onClick={() => { setStatusFilter(tab.value); setPage(1); }}
              className={`px-4 py-3 text-sm rounded-t-md transition-colors border-b-2 -mb-px ${
                statusFilter === tab.value
                  ? "text-[var(--text-primary)] border-[var(--text-primary)] font-medium"
                  : "text-[var(--text-muted)] border-transparent hover:text-[var(--text-primary)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search + bulk */}
        <div className="flex items-center gap-3 px-6 py-4 border-b border-[var(--border-subtle)]">
          <div className="relative flex-1 max-w-sm">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              placeholder={`Search ${title.toLowerCase()}...`}
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="w-full h-10 pl-10 pr-4 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] focus:ring-1 focus:ring-[var(--text-primary)]"
            />
          </div>
          <span className="text-sm text-[var(--text-muted)]">{total} {title.toLowerCase()}</span>
          {selected.size > 0 && (
            <Button
              variant="danger"
              size="sm"
              icon={<Trash2 size={14} />}
              onClick={() => {
                selected.forEach((id) => deleteMutation.mutate(id));
                setSelected(new Set());
              }}
            >
              Delete ({selected.size})
            </Button>
          )}
        </div>

        {/* Table */}
        <div className="flex-1 overflow-y-auto">
          {postsQ.isLoading ? (
            <SkeletonTable rows={8} cols={5} />
          ) : postsQ.isError ? (
            <div className="p-12 text-center">
              <p className="text-[var(--status-red)] text-base mb-4">Failed to load {title.toLowerCase()}</p>
              <Button variant="ghost" size="sm" onClick={() => postsQ.refetch()}>
                <RefreshCw size={14} /> Retry
              </Button>
            </div>
          ) : postsQ.data?.data.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-28">
              <p className="text-[var(--text-secondary)] text-base mb-2">No {title.toLowerCase()} found</p>
              <p className="text-[var(--text-muted)] text-sm mb-6">
                {search ? "Try a different search term" : `Create your first ${postType}`}
              </p>
              <Button variant="primary" size="sm" onClick={() => navigate(`${baseRoute}/new`)}>
                Create {postType}
              </Button>
            </div>
          ) : (
            <table className="w-full">
              <thead className="sticky top-0 z-10 bg-[var(--bg-secondary)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="w-12 px-5 py-4">
                    <input
                      type="checkbox"
                      checked={selected.size === (postsQ.data?.data.length ?? 0) && selected.size > 0}
                      onChange={toggleAll}
                      className="accent-white cursor-pointer w-4 h-4"
                    />
                  </th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Title</th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Status</th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Date</th>
                  <th className="text-right px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody>
                {postsQ.data!.data.map((post) => (
                  <tr
                    key={post.id}
                    className={`border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group ${
                      selected.has(post.id) ? "bg-[var(--accent-muted)]" : ""
                    }`}
                  >
                    <td className="px-5 py-4 w-12">
                      <input
                        type="checkbox"
                        checked={selected.has(post.id)}
                        onChange={() => toggleSelect(post.id)}
                        className="accent-white cursor-pointer w-4 h-4"
                        onClick={(e) => e.stopPropagation()}
                      />
                    </td>
                    <td className="px-5 py-4 cursor-pointer" onClick={() => navigate(`${baseRoute}/${post.id}/edit`)}>
                      <span className="font-medium text-[var(--text-primary)] hover:underline">
                        {post.title.rendered || "(no title)"}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <Badge variant={statusToBadgeVariant(post.status)}>{post.status}</Badge>
                    </td>
                    <td className="px-5 py-4 text-[var(--text-muted)] text-sm whitespace-nowrap">
                      {formatRelativeTime(post.date)}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`${baseRoute}/${post.id}/edit`)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteMutation.mutate(post.id)}
                          className="text-[var(--status-red)]"
                        >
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

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] shrink-0">
            <span className="text-sm text-[var(--text-muted)]">
              Page {page} of {totalPages} · {total} total
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                icon={<ChevronLeft size={14} />}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
              >
                Next <ChevronRight size={14} />
              </Button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
