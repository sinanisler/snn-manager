import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSiteStore } from "../../store/sites";
import { wpRequest, wpRequestPaginated } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { SkeletonTable } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { formatRelativeTime, stripHtml, truncate } from "../../lib/utils";
import type { WPComment } from "../../types/wordpress";
import {
  Check,
  X,
  Trash2,
  Search,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  RefreshCw,
} from "lucide-react";

type CommentFilter = "all" | "hold" | "approve" | "spam" | "trash";

export function CommentsScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [filter, setFilter] = useState<CommentFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const PER_PAGE = 20;

  const params: Array<[string, string]> = [
    ["per_page", String(PER_PAGE)],
    ["page", String(page)],
    ["_fields", "id,author_name,author_email,content,status,date,post,link"],
  ];
  if (filter !== "all") params.push(["status", filter]);
  if (search) params.push(["search", search]);

  const commentsQ = useQuery({
    queryKey: ["comments", site?.id, filter, search, page],
    enabled: !!site,
    queryFn: () =>
      wpRequestPaginated<WPComment>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/comments",
        queryParams: params,
      }),
    placeholderData: (prev) => prev,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      wpRequest({
        site: site!,
        method: "PUT",
        endpoint: `wp-json/wp/v2/comments/${id}`,
        body: { status },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["comments", site?.id] });
      toast({ type: "success", title: "Comment updated" });
    },
    onError: (err: Error) => toast({ type: "error", title: "Failed", description: err.message }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      wpRequest({
        site: site!,
        method: "DELETE",
        endpoint: `wp-json/wp/v2/comments/${id}`,
        queryParams: [["force", "true"]],
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["comments", site?.id] });
      setSelected(new Set());
      toast({ type: "success", title: "Comment deleted" });
    },
    onError: (err: Error) => toast({ type: "error", title: "Delete failed", description: err.message }),
  });

  const filterTabs: { label: string; value: CommentFilter }[] = [
    { label: "All", value: "all" },
    { label: "Pending", value: "hold" },
    { label: "Approved", value: "approve" },
    { label: "Spam", value: "spam" },
    { label: "Trash", value: "trash" },
  ];

  const total = commentsQ.data?.total ?? 0;
  const totalPages = commentsQ.data?.totalPages ?? 1;
  const items = commentsQ.data?.data ?? [];

  function toggleSelect(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (selected.size === items.length) setSelected(new Set());
    else setSelected(new Set(items.map((c) => c.id)));
  }

  return (
    <AppShell title="Comments">
      <div className="flex flex-col h-full">
        {/* Tabs */}
        <div className="flex items-center gap-1 px-6 pt-4 border-b border-[var(--border-subtle)]">
          {filterTabs.map((tab) => (
            <button
              key={tab.value}
              onClick={() => { setFilter(tab.value); setPage(1); }}
              className={`px-3 py-2 text-xs rounded-t-md transition-colors border-b-2 ${
                filter === tab.value
                  ? "text-[var(--text-primary)] border-[var(--text-primary)]"
                  : "text-[var(--text-muted)] border-transparent hover:text-[var(--text-primary)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-3 px-6 py-3 border-b border-[var(--border-subtle)]">
          <div className="relative flex-1 max-w-xs">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              placeholder="Search comments…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="w-full h-8 pl-8 pr-3 rounded-md text-sm bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)]"
            />
          </div>
          <span className="text-xs text-[var(--text-muted)]">{total} comments</span>
          {selected.size > 0 && (
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                icon={<Check size={13} className="text-[var(--status-green)]" />}
                onClick={() => selected.forEach((id) => updateMutation.mutate({ id, status: "approve" }))}
              >
                Approve
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon={<X size={13} className="text-[var(--status-amber)]" />}
                onClick={() => selected.forEach((id) => updateMutation.mutate({ id, status: "spam" }))}
              >
                Spam
              </Button>
              <Button
                variant="danger"
                size="sm"
                icon={<Trash2 size={13} />}
                onClick={() => { selected.forEach((id) => deleteMutation.mutate(id)); setSelected(new Set()); }}
              >
                Delete ({selected.size})
              </Button>
            </div>
          )}
        </div>

        {/* Table */}
        <div className="flex-1 overflow-y-auto">
          {commentsQ.isLoading ? (
            <SkeletonTable rows={8} cols={4} />
          ) : commentsQ.isError ? (
            <div className="p-8 text-center">
              <p className="text-[var(--status-red)] text-sm mb-2">Failed to load comments</p>
              <Button variant="ghost" size="sm" icon={<RefreshCw size={13} />} onClick={() => commentsQ.refetch()}>
                Retry
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20">
              <MessageCircle size={40} className="text-[var(--text-muted)] mb-3" />
              <p className="text-[var(--text-secondary)] text-sm">No comments found</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-[var(--bg-secondary)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selected.size === items.length && items.length > 0}
                      onChange={toggleAll}
                      className="accent-white cursor-pointer"
                    />
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Author</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Comment</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Date</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((comment) => (
                  <tr
                    key={comment.id}
                    className={`border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group ${
                      selected.has(comment.id) ? "bg-[var(--accent-muted)]" : ""
                    }`}
                  >
                    <td className="px-4 py-3 w-10">
                      <input
                        type="checkbox"
                        checked={selected.has(comment.id)}
                        onChange={() => toggleSelect(comment.id)}
                        className="accent-white cursor-pointer"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div>
                        <p className="font-medium text-[var(--text-primary)] text-xs">{comment.author_name}</p>
                        <p className="text-[var(--text-muted)] text-xs">{comment.author_email}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3 max-w-sm">
                      <p className="text-[var(--text-secondary)] text-xs leading-relaxed line-clamp-2">
                        {truncate(stripHtml(comment.content.rendered), 120)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={comment.status === "approved" ? "green" : comment.status === "spam" ? "red" : "amber"}>
                        {comment.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)] text-xs whitespace-nowrap">
                      {formatRelativeTime(comment.date)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        {comment.status !== "approved" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<Check size={13} className="text-[var(--status-green)]" />}
                            onClick={() => updateMutation.mutate({ id: comment.id, status: "approve" })}
                          >
                            Approve
                          </Button>
                        )}
                        {comment.status !== "spam" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<X size={13} />}
                            onClick={() => updateMutation.mutate({ id: comment.id, status: "spam" })}
                          >
                            Spam
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteMutation.mutate(comment.id)}
                          className="text-[var(--status-red)]"
                        >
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

        {/* Pagination */}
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
