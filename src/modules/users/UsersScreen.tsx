import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSiteStore } from "../../store/sites";
import { wpRequest, wpRequestPaginated } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { SkeletonTable } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { formatRelativeTime } from "../../lib/utils";
import type { WPUser } from "../../types/wordpress";
import {
  Trash2,
  Search,
  ChevronLeft,
  ChevronRight,
  Users,
  RefreshCw,
  Shield,
} from "lucide-react";

type RoleFilter = "all" | "administrator" | "editor" | "author" | "contributor" | "subscriber";
const ROLE_COLORS: Record<string, "purple" | "blue" | "green" | "amber" | "default"> = {
  administrator: "purple",
  editor: "blue",
  author: "green",
  contributor: "amber",
  subscriber: "default",
};

interface EditUserModal {
  user: WPUser;
  role: string;
}

export function UsersScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<EditUserModal | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const PER_PAGE = 20;

  // Fetch the currently authenticated user so we can protect them from self-deletion
  const currentUserQ = useQuery({
    queryKey: ["current-user", site?.id],
    enabled: !!site,
    staleTime: 5 * 60_000,
    queryFn: () =>
      wpRequest<WPUser>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/users/me",
        queryParams: [["context", "edit"]],
      }),
  });
  const currentUserId = currentUserQ.data?.id;

  const params: Array<[string, string]> = [
    ["per_page", String(PER_PAGE)],
    ["page", String(page)],
    ["context", "edit"],
    ["_fields", "id,name,email,slug,roles,registered_date,avatar_urls,link"],
  ];
  if (roleFilter !== "all") params.push(["roles", roleFilter]);
  if (search) params.push(["search", search]);

  const usersQ = useQuery({
    queryKey: ["users", site?.id, roleFilter, search, page],
    enabled: !!site,
    queryFn: () =>
      wpRequestPaginated<WPUser>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/users",
        queryParams: params,
      }),
    placeholderData: (prev) => prev,
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: number; role: string }) =>
      wpRequest({
        site: site!,
        method: "PUT",
        endpoint: `wp-json/wp/v2/users/${userId}`,
        body: { roles: [role] },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users", site?.id] });
      setEditing(null);
      toast({ type: "success", title: "Role updated" });
    },
    onError: (err: Error) => toast({ type: "error", title: "Update failed", description: err.message }),
  });

  const deleteMutation = useMutation({
    mutationFn: (userId: number) =>
      wpRequest({
        site: site!,
        method: "DELETE",
        endpoint: `wp-json/wp/v2/users/${userId}`,
        queryParams: [["force", "true"], ["reassign", "1"]],
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users", site?.id] });
      setSelected(new Set());
      toast({ type: "success", title: "User deleted" });
    },
    onError: (err: Error) => toast({ type: "error", title: "Delete failed", description: err.message }),
  });

  const roleTabs: { label: string; value: RoleFilter }[] = [
    { label: "All", value: "all" },
    { label: "Admins", value: "administrator" },
    { label: "Editors", value: "editor" },
    { label: "Authors", value: "author" },
    { label: "Contributors", value: "contributor" },
    { label: "Subscribers", value: "subscriber" },
  ];

  const total = usersQ.data?.total ?? 0;
  const totalPages = usersQ.data?.totalPages ?? 1;
  const items = usersQ.data?.data ?? [];

  function toggleSelect(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  return (
    <AppShell title="Users">
      <div className="flex flex-col h-full">
        {/* Tabs */}
        <div className="flex items-center gap-1 px-6 pt-5 pb-0 border-b border-[var(--border-subtle)] overflow-x-auto">
          {roleTabs.map((tab) => (
            <button
              key={tab.value}
              onClick={() => { setRoleFilter(tab.value); setPage(1); }}
              className={`px-4 py-3 text-sm whitespace-nowrap rounded-t-md transition-colors border-b-2 -mb-px ${
                roleFilter === tab.value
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
              placeholder="Search users…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="w-full h-10 pl-10 pr-4 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)]"
            />
          </div>
          <span className="text-sm text-[var(--text-muted)]">{total} users</span>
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

        {/* Table */}
        <div className="flex-1 overflow-y-auto">
          {usersQ.isLoading ? (
            <SkeletonTable rows={8} cols={5} />
          ) : usersQ.isError ? (
            <div className="p-12 text-center">
              <p className="text-[var(--status-red)] text-base mb-4">Failed to load users</p>
              <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={() => usersQ.refetch()}>Retry</Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-28">
              <Users size={44} className="text-[var(--text-muted)] mb-4" />
              <p className="text-[var(--text-secondary)] text-base">No users found</p>
            </div>
          ) : (
            <table className="w-full">
              <thead className="sticky top-0 z-10 bg-[var(--bg-secondary)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="w-12 px-5 py-4">
                    <input
                      type="checkbox"
                      checked={selected.size === items.length && items.length > 0}
                      onChange={() => selected.size === items.length ? setSelected(new Set()) : setSelected(new Set(items.map((u) => u.id)))}
                      className="accent-white cursor-pointer w-4 h-4"
                    />
                  </th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">User</th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Role</th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Email</th>
                  <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Registered</th>
                  <th className="text-right px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((user) => (
                  <tr
                    key={user.id}
                    className={`border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group ${
                      selected.has(user.id) ? "bg-[var(--accent-muted)]" : ""
                    }`}
                  >
                    <td className="px-5 py-4 w-12">
                      {/* Don't allow selecting administrators or the current user */}
                      {user.id !== currentUserId && !(user.roles ?? []).includes("administrator") ? (
                        <input
                          type="checkbox"
                          checked={selected.has(user.id)}
                          onChange={() => toggleSelect(user.id)}
                          className="accent-white cursor-pointer w-4 h-4"
                        />
                      ) : (
                        <span className="w-4 h-4 block" />
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        {user.avatar_urls?.["48"] ? (
                          <img
                            src={user.avatar_urls["48"]}
                            alt={user.name}
                            className="w-9 h-9 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-[var(--bg-tertiary)] flex items-center justify-center text-sm font-bold text-[var(--text-muted)]">
                            {user.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <p className="font-medium text-[var(--text-primary)] text-sm">{user.name}</p>
                          <p className="text-[var(--text-muted)] text-sm">@{user.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      {(user.roles ?? []).map((r) => (
                        <Badge key={r} variant={ROLE_COLORS[r] ?? "default"}>{r}</Badge>
                      ))}
                    </td>
                    <td className="px-5 py-4 text-[var(--text-secondary)] text-sm">{user.email}</td>
                    <td className="px-5 py-4 text-[var(--text-muted)] text-sm whitespace-nowrap">
                      {user.registered_date ? formatRelativeTime(user.registered_date) : "–"}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Shield size={14} />}
                          onClick={() => setEditing({ user, role: (user.roles ?? [])[0] ?? "subscriber" })}
                        >
                          Role
                        </Button>
                        {/* Never show delete for the current user or for administrators */}
                        {user.id !== currentUserId && !(user.roles ?? []).includes("administrator") && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => deleteMutation.mutate(user.id)}
                            className="text-[var(--status-red)]"
                          >
                            <Trash2 size={14} />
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

      {/* Edit role modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setEditing(null)}>
          <div className="bg-[var(--bg-secondary)] border border-[var(--border-default)] rounded-xl p-6 w-80 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-[var(--text-primary)] mb-4">Edit Role — {editing.user.name}</h3>
            <select
              value={editing.role}
              onChange={(e) => setEditing({ ...editing, role: e.target.value })}
              className="w-full h-11 px-4 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--text-primary)] mb-4"
            >
              {["administrator", "editor", "author", "contributor", "subscriber"].map((r) => (
                <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>Cancel</Button>
              <Button
                variant="primary"
                size="sm"
                loading={updateRoleMutation.isPending}
                onClick={() => updateRoleMutation.mutate({ userId: editing.user.id, role: editing.role })}
              >
                Save
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
