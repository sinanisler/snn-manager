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
  Pencil,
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
  const [editingComment, setEditingComment] = useState<WPComment | null>(null);
  const [editContent, setEditContent] = useState("");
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

  const editContentMutation = useMutation({
    mutationFn: ({ id, content }: { id: number; content: string }) =>
      wpRequest({
        site: site!,
        method: "PUT",
        endpoint: `wp-json/wp/v2/comments/${id}`,
        body: { content },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["comments", site?.id] });
      setEditingComment(null);
      toast({ type: "success", title: "Comment saved" });
    },
    onError: (err: Error) => toast({ type: "error", title: "Save failed", description: err.message }),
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
        <div className="flex items-center gap-1 px-6 pt-5 pb-0 border-b border-[var(--border-subtle)]">
          {filterTabs.map((tab) => (
            <button
              key={tab.value}
              onClick={() => { setFilter(tab.value); setPage(1); }}
              className={`px-4 py-3 text-sm rounded-t-md transition-colors border-b-2 -mb-px ${
                filter === tab.value
                  ? "text-[var(--text-primary)] border-[var(--text-primary)] font-medium"
                  : "text-[var(--text-muted)] border-transparent hover:text-[var(--text-primary)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-3 px-6 py-4 border-b border-[var(--border-subtle)]">
          <div className="relative flex-1 max-w-sm">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              placeholder="Search comments…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="w-full h-10 pl-10 pr-4 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)]"
            />
          </div>
          <span className="text-sm text-[var(--text-muted)]">{total} comments</span>
          {selected.size > 0 && (
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                icon={<Check size={14} className="text-[var(--status-green)]" />}
                onClick={() => selected.forEach((id) => updateMutation.mutate({ id, status: "approve" }))}
              >
                Approve
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon={<X size={14} className="text-[var(--status-amber)]" />}
                onClick={() => selected.forEach((id) => updateMutation.mutate({ id, status: "spam" }))}
              >
                Spam
              </Button>
              <Button
                variant="danger"
                size="sm"
                icon={<Trash2 size={14} />}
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
            <div className="p-12 text-center">
              <p className="text-[var(--status-red)] text-base mb-4">Failed to load comments</p>
              <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={() => commentsQ.refetch()}>
                Retry
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-28">
              <MessageCircle size={44} className="text-[var(--text-muted)] mb-4" />
              <p className="text-[var(--text-secondary)] text-base">No comments found</p>
            </div>
          ) : (
            <table className="w-full">
              <thead className="sticky top-0 z-10 bg-[var(--bg-secondary)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="w-12 px-5 py-4">
                    <input
                      type="checkbox"
                      checked={selected.size === items.length && items.length > 0}
                      onChange={toggleAll}
                      className="accent-white cursor-pointer w-4 h-4"
                    />
                  </th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Author</th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Comment</th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Status</th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Date</th>
                  <th className="text-right px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Actions</th>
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
                    <td className="px-5 py-4 w-12">
                      <input
                        type="checkbox"
                        checked={selected.has(comment.id)}
                        onChange={() => toggleSelect(comment.id)}
                        className="accent-white cursor-pointer w-4 h-4"
                      />
                    </td>
                    <td className="px-5 py-4">
                      <div>
                        <p className="font-medium text-[var(--text-primary)] text-sm">{comment.author_name}</p>
                        <p className="text-[var(--text-muted)] text-sm">{comment.author_email}</p>
                      </div>
                    </td>
                    <td className="px-5 py-4 max-w-sm">
                      <p className="text-[var(--text-secondary)] text-sm leading-relaxed line-clamp-2">
                        {truncate(stripHtml(comment.content.rendered), 120)}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      <Badge variant={comment.status === "approved" ? "green" : comment.status === "spam" ? "red" : "amber"}>
                        {comment.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-4 text-[var(--text-muted)] text-sm whitespace-nowrap">
                      {formatRelativeTime(comment.date)}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Pencil size={14} />}
                          onClick={() => { setEditingComment(comment); setEditContent(stripHtml(comment.content.rendered)); }}
                        >
                          Edit
                        </Button>
                        {comment.status !== "approved" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<Check size={14} className="text-[var(--status-green)]" />}
                            onClick={() => updateMutation.mutate({ id: comment.id, status: "approve" })}
                          >
                            Approve
                          </Button>
                        )}
                        {comment.status !== "spam" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<X size={14} />}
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
            <span className="text-sm text-[var(--text-muted)]">Page {page} of {totalPages}</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} icon={<ChevronLeft size={14} />}>Previous</Button>
              <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>Next <ChevronRight size={14} /></Button>
            </div>
          </div>
        )}
      </div>

      {/* Edit comment modal */}
      {editingComment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setEditingComment(null)}>
          <div
            className="bg-[var(--bg-secondary)] border border-[var(--border-default)] rounded-xl p-6 w-[560px] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">Edit Comment</h3>
                <p className="text-sm text-[var(--text-muted)] mt-0.5">by {editingComment.author_name}</p>
              </div>
              <button onClick={() => setEditingComment(null)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] text-lg leading-none">✕</button>
            </div>
            <textarea
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              rows={6}
              className="w-full px-4 py-3 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] resize-y focus:outline-none focus:border-[var(--text-primary)] mb-4"
              placeholder="Comment content…"
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setEditingComment(null)}>Cancel</Button>
              <Button
                variant="primary"
                size="sm"
                loading={editContentMutation.isPending}
                onClick={() => editContentMutation.mutate({ id: editingComment.id, content: editContent })}
                disabled={!editContent.trim()}
              >
                Save changes
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
