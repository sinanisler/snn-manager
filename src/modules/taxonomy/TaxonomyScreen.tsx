import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { useSiteStore } from "../../store/sites";
import { wpRequest, wpRequestPaginated } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { SkeletonTable } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import type { WPCategory, WPTag } from "../../types/wordpress";
import {
  Plus,
  Trash2,
  Search,
  ChevronLeft,
  ChevronRight,
  Tag,
  FolderOpen,
  RefreshCw,
  Check,
} from "lucide-react";

interface TaxonomyScreenProps {
  type: "categories" | "tags" | "custom";
}

type Term = WPCategory | WPTag;

function isCategory(t: Term): t is WPCategory {
  return "parent" in t;
}

interface TermForm {
  name: string;
  slug: string;
  description: string;
  parent: number;
}

const EMPTY_FORM: TermForm = { name: "", slug: "", description: "", parent: 0 };

export function TaxonomyScreen({ type }: TaxonomyScreenProps) {
  const { taxonomySlug } = useParams<{ taxonomySlug?: string }>();
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const capsMap = useSiteStore((s) => s.capabilities);
  const activeSiteId = useSiteStore((s) => s.activeSiteId);
  const caps = activeSiteId ? capsMap[activeSiteId] : undefined;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<TermForm>(EMPTY_FORM);
  const [editId, setEditId] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [showForm, setShowForm] = useState(false);
  const PER_PAGE = 20;

  // For custom taxonomy, look up its rest_base from capabilities
  const customTax = type === "custom" && taxonomySlug
    ? caps?.customTaxonomies?.find((t) => t.slug === taxonomySlug)
    : undefined;

  const endpoint = type === "categories"
    ? "wp-json/wp/v2/categories"
    : type === "tags"
    ? "wp-json/wp/v2/tags"
    : customTax
    ? `wp-json/wp/v2/${customTax.rest_base}`
    : "wp-json/wp/v2/tags"; // fallback

  const isHierarchical = type === "categories" || (customTax?.hierarchical ?? false);

  const params: Array<[string, string]> = [
    ["per_page", String(PER_PAGE)],
    ["page", String(page)],
    ["_fields", isHierarchical ? "id,name,slug,description,count,parent" : "id,name,slug,description,count"],
    ["orderby", "name"],
    ["order", "asc"],
  ];
  if (search) params.push(["search", search]);

  const termsQ = useQuery({
    queryKey: [type, site?.id, search, page],
    enabled: !!site,
    queryFn: () =>
      wpRequestPaginated<Term>({
        site: site!,
        method: "GET",
        endpoint,
        queryParams: params,
      }),
    placeholderData: (prev) => prev,
  });

  const createMutation = useMutation({
    mutationFn: (body: Partial<TermForm>) =>
      wpRequest({ site: site!, method: "POST", endpoint, body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [type, site?.id] });
      setForm(EMPTY_FORM);
      setShowForm(false);
      toast({ type: "success", title: type === "categories" ? "Category created" : "Tag created" });
    },
    onError: (err: Error) => toast({ type: "error", title: "Create failed", description: err.message }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<TermForm> }) =>
      wpRequest({ site: site!, method: "PUT", endpoint: `${endpoint}/${id}`, body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [type, site?.id] });
      setEditId(null);
      setForm(EMPTY_FORM);
      toast({ type: "success", title: "Updated" });
    },
    onError: (err: Error) => toast({ type: "error", title: "Update failed", description: err.message }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      wpRequest({ site: site!, method: "DELETE", endpoint: `${endpoint}/${id}`, queryParams: [["force", "true"]] }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [type, site?.id] });
      setSelected(new Set());
      toast({ type: "success", title: "Deleted" });
    },
    onError: (err: Error) => toast({ type: "error", title: "Delete failed", description: err.message }),
  });

  function startEdit(term: Term) {
    setEditId(term.id);
    setForm({
      name: term.name,
      slug: term.slug,
      description: term.description ?? "",
      parent: isCategory(term) ? term.parent : 0,
    });
    setShowForm(true);
  }

  function handleSubmit() {
    const body: Partial<TermForm> = { name: form.name, slug: form.slug || undefined, description: form.description || undefined };
    if (type === "categories") body.parent = form.parent;
    if (editId !== null) {
      updateMutation.mutate({ id: editId, body });
    } else {
      createMutation.mutate(body);
    }
  }

  const total = termsQ.data?.total ?? 0;
  const totalPages = termsQ.data?.totalPages ?? 1;
  const items = termsQ.data?.data ?? [];
  const Icon = type === "categories" || isHierarchical ? FolderOpen : Tag;
  const label = type === "categories" ? "Category" : type === "tags" ? "Tag" : (customTax?.name?.replace(/s$/, "") ?? "Term");
  const screenTitle = type === "categories" ? "Categories" : type === "tags" ? "Tags" : (customTax?.name ?? "Taxonomy");

  return (
    <AppShell
      title={screenTitle}
      actions={
        <Button
          variant="primary"
          size="sm"
          icon={<Plus size={14} />}
          onClick={() => { setForm(EMPTY_FORM); setEditId(null); setShowForm(true); }}
        >
          New {label}
        </Button>
      }
    >
      <div className="flex h-full overflow-hidden">
        {/* Table */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Toolbar */}
          <div className="flex items-center gap-3 px-6 py-4 border-b border-[var(--border-subtle)]">
            <div className="relative flex-1 max-w-sm">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                placeholder={`Search ${type}…`}
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                className="w-full h-10 pl-10 pr-4 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)]"
              />
            </div>
            <span className="text-sm text-[var(--text-muted)]">{total} {type}</span>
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
            {termsQ.isLoading ? (
              <SkeletonTable rows={8} cols={4} />
            ) : termsQ.isError ? (
              <div className="p-12 text-center">
                <p className="text-[var(--status-red)] text-base mb-4">Failed to load {type}</p>
                <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={() => termsQ.refetch()}>Retry</Button>
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-28">
                <Icon size={44} className="text-[var(--text-muted)] mb-4" />
                <p className="text-[var(--text-secondary)] text-base mb-6">No {screenTitle.toLowerCase()} found</p>
                <Button variant="primary" size="sm" onClick={() => { setForm(EMPTY_FORM); setEditId(null); setShowForm(true); }}>
                  Create {label}
                </Button>
              </div>
            ) : (
              <table className="w-full">
                <thead className="sticky top-0 z-10 bg-[var(--bg-secondary)]">
                  <tr className="border-b border-[var(--border-subtle)]">
                    <th className="w-12 px-5 py-4">
                      <input
                        type="checkbox"
                        checked={selected.size === items.length && items.length > 0}
                        onChange={() => selected.size === items.length ? setSelected(new Set()) : setSelected(new Set(items.map((t) => t.id)))}
                        className="accent-white cursor-pointer w-4 h-4"
                      />
                    </th>
                    <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Name</th>
                    <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Slug</th>
                    {isHierarchical && (
                      <th className="text-left px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Parent</th>
                    )}
                    <th className="text-right px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Posts</th>
                    <th className="text-right px-5 py-4 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((term) => (
                    <tr
                      key={term.id}
                      className={`border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors group ${
                        selected.has(term.id) ? "bg-[var(--accent-muted)]" : ""
                      }`}
                    >
                      <td className="px-5 py-4 w-12">
                        <input
                          type="checkbox"
                          checked={selected.has(term.id)}
                          onChange={() => setSelected((prev) => { const n = new Set(prev); n.has(term.id) ? n.delete(term.id) : n.add(term.id); return n; })}
                          className="accent-white cursor-pointer w-4 h-4"
                        />
                      </td>
                      <td className="px-5 py-4">
                        <span className="font-medium text-[var(--text-primary)] text-sm">{term.name}</span>
                      </td>
                      <td className="px-5 py-4 text-[var(--text-muted)] text-sm font-mono">{term.slug}</td>
                      {isHierarchical && (
                        <td className="px-5 py-4 text-[var(--text-muted)] text-sm">
                          {isCategory(term) && term.parent ? `#${term.parent}` : "–"}
                        </td>
                      )}
                      <td className="px-5 py-4 text-right text-[var(--text-muted)] text-sm">{term.count}</td>
                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button variant="ghost" size="sm" onClick={() => startEdit(term)}>Edit</Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => deleteMutation.mutate(term.id)}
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

        {/* Sidebar form */}
        {showForm && (
          <div className="w-80 shrink-0 border-l border-[var(--border-subtle)] overflow-y-auto bg-[var(--bg-secondary)] p-5">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                {editId !== null ? `Edit ${label}` : `New ${label}`}
              </h3>
              <button onClick={() => setShowForm(false)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] text-lg leading-none">✕</button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-[var(--text-muted)] mb-1.5">Name *</label>
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full h-10 px-4 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)]"
                  placeholder="Name"
                />
              </div>
              <div>
                <label className="block text-sm text-[var(--text-muted)] mb-1.5">Slug</label>
                <input
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  className="w-full h-10 px-4 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] font-mono"
                  placeholder="auto-generated"
                />
              </div>
              <div>
                <label className="block text-sm text-[var(--text-muted)] mb-1.5">Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={3}
                  className="w-full px-4 py-3 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] resize-y"
                  placeholder="Optional description"
                />
              </div>
              {isHierarchical && (
                <div>
                  <label className="block text-sm text-[var(--text-muted)] mb-1.5">Parent term</label>
                  <select
                    value={form.parent}
                    onChange={(e) => setForm({ ...form, parent: Number(e.target.value) })}
                    className="w-full h-11 px-4 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] focus:outline-none"
                  >
                    <option value={0}>None (top-level)</option>
                    {items.filter((t) => t.id !== editId).map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="ghost" size="sm" onClick={() => setShowForm(false)}>Cancel</Button>
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Check size={14} />}
                  loading={createMutation.isPending || updateMutation.isPending}
                  onClick={handleSubmit}
                  disabled={!form.name.trim()}
                >
                  {editId !== null ? "Update" : "Create"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
