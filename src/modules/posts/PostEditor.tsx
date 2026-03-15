import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSiteStore } from "../../store/sites";
import { wpRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Badge, statusToBadgeVariant } from "../../components/ui/Badge";
import { useToast } from "../../components/ui/Toast";
import { Skeleton } from "../../components/ui/Skeleton";
import { formatRelativeTime, stripHtml, truncate } from "../../lib/utils";
import { GutenbergEditor } from "../../components/ui/GutenbergEditor";
import type { WPPost, WPCategory, WPTag, WPPostStatus } from "../../types/wordpress";
import MarkdownIt from "markdown-it";
import {
  Save,
  Globe,
  Lock,
  FileText,
  Tag,
  Image,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  X,
  Bold,
  Italic,
  Quote,
  Code,
  Link,
  List,
  ListOrdered,
  Eye,
  EyeOff,
  Minus,
} from "lucide-react";

const md = new MarkdownIt({ html: false, breaks: true, linkify: true });

interface PostEditorProps {
  postType?: string;
  restBase?: string;
  cptLabel?: string;
}

interface PostDraft {
  title: string;
  content: string;
  excerpt: string;
  status: WPPostStatus;
  categoryIds: number[];
  tagIds: number[];
  featuredMediaId: number | null;
  slug: string;
}

export function PostEditor({ postType = "post", restBase, cptLabel }: PostEditorProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isNew = !id;
  const isCpt = restBase !== undefined;
  const endpoint = restBase
    ? `wp-json/wp/v2/${restBase}`
    : postType === "page"
    ? "wp-json/wp/v2/pages"
    : "wp-json/wp/v2/posts";

  const [draft, setDraft] = useState<PostDraft>({
    title: "",
    content: "",
    excerpt: "",
    status: "draft",
    categoryIds: [],
    tagIds: [],
    featuredMediaId: null,
    slug: "",
  });
  const [isDirty, setIsDirty] = useState(false);
  const [showMeta, setShowMeta] = useState(true);
  const [tagInput, setTagInput] = useState("");
  const [previewMode, setPreviewMode] = useState(false);
  const [blockEditorMode, setBlockEditorMode] = useState(true); // true = Gutenberg blocks, false = HTML textarea
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const autoSaveRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedRef = useRef<Date | null>(null);

  function patch<K extends keyof PostDraft>(key: K, value: PostDraft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
  }

  // Toolbar formatting helper
  function applyFormat(before: string, after: string, example = "text") {
    const el = contentRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = draft.content.slice(start, end) || example;
    const newContent =
      draft.content.slice(0, start) + before + selected + after + draft.content.slice(end);
    patch("content", newContent);
    // restore focus + selection after state update
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  }

  function insertLinePrefix(prefix: string) {
    const el = contentRef.current;
    if (!el) return;
    const start = el.selectionStart;
    // walk back to start of line
    let lineStart = start;
    while (lineStart > 0 && draft.content[lineStart - 1] !== "\n") lineStart--;
    const newContent = draft.content.slice(0, lineStart) + prefix + draft.content.slice(lineStart);
    patch("content", newContent);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length);
    });
  }

  const previewHtml = useMemo(
    () => blockEditorMode ? (draft.content || "") : md.render(draft.content || ""),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draft.content, blockEditorMode]
  );

  // Load existing post
  const postQ = useQuery({
    queryKey: [postType, id],
    enabled: !!site && !isNew,
    queryFn: () =>
      wpRequest<WPPost>({
        site: site!,
        method: "GET",
        endpoint: `${endpoint}/${id}`,
        queryParams: [["context", "edit"]],
      }),
  });

  useEffect(() => {
    if (postQ.data) {
      const p = postQ.data;
      setDraft({
        title: p.title.raw ?? p.title.rendered,
        content: p.content.raw ?? p.content.rendered,
        excerpt: p.excerpt.raw ?? p.excerpt.rendered ?? "",
        status: p.status,
        categoryIds: p.categories ?? [],
        tagIds: p.tags ?? [],
        featuredMediaId: p.featured_media || null,
        slug: p.slug ?? "",
      });
      setIsDirty(false);
    }
  }, [postQ.data]);

  // Load categories (posts only)
  const categoriesQ = useQuery({
    queryKey: ["categories", site?.id],
    enabled: !!site && postType === "post",
    queryFn: () =>
      wpRequest<WPCategory[]>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/categories",
        queryParams: [["per_page", "100"]],
      }),
  });

  // Load tags (posts only)
  const tagsQ = useQuery({
    queryKey: ["tags", site?.id],
    enabled: !!site && postType === "post",
    queryFn: () =>
      wpRequest<WPTag[]>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/tags",
        queryParams: [["per_page", "100"]],
      }),
  });

  const saveMutation = useMutation({
    mutationFn: async (status?: WPPostStatus) => {
      const body: Record<string, unknown> = {
        title: draft.title,
        content: draft.content,
        excerpt: draft.excerpt,
        status: status ?? draft.status,
        slug: draft.slug || undefined,
      };
      if (postType === "post") {
        body.categories = draft.categoryIds;
        body.tags = draft.tagIds;
      }
      if (draft.featuredMediaId) body.featured_media = draft.featuredMediaId;

      return wpRequest<WPPost>({
        site: site!,
        method: isNew ? "POST" : "PUT",
        endpoint: isNew ? endpoint : `${endpoint}/${id}`,
        body,
      });
    },
    onSuccess: (saved, vars) => {
      setIsDirty(false);
      lastSavedRef.current = new Date();
      queryClient.invalidateQueries({ queryKey: [postType + "s", site?.id] });
      const statusUsed = vars ?? draft.status;
      if (isNew) {
        navigate(`${backRoute}/${saved.id}/edit`, { replace: true });
      }
      toast({ type: "success", title: statusUsed === "publish" ? "Published!" : "Saved" });
    },
    onError: (err: Error) => toast({ type: "error", title: "Save failed", description: err.message }),
  });

  // Auto-save draft every 30 seconds
  useEffect(() => {
    if (!isDirty || isNew) return;
    if (autoSaveRef.current) clearTimeout(autoSaveRef.current);
    autoSaveRef.current = setTimeout(() => {
      if (draft.status === "draft" || draft.status === "pending") {
        saveMutation.mutate(undefined);
      }
    }, 30_000);
    return () => { if (autoSaveRef.current) clearTimeout(autoSaveRef.current); };
  }, [draft, isDirty, isNew]);

  // Ctrl+S save shortcut
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault();
        saveMutation.mutate(undefined);
      }
    },
    [saveMutation]
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const handleTagInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const val = tagInput.trim().toLowerCase();
      if (!val) return;
      // Find existing tag
      const existing = tagsQ.data?.find(
        (t) => t.name.toLowerCase() === val || t.slug === val
      );
      if (existing && !draft.tagIds.includes(existing.id)) {
        patch("tagIds", [...draft.tagIds, existing.id]);
      }
      setTagInput("");
    }
  };

  const isLoading = !isNew && postQ.isLoading;
  const backRoute = isCpt ? `/cpt/${postType}` : postType === "page" ? "/pages" : "/posts";
  const label = cptLabel ?? (postType === "page" ? "Page" : "Post");

  return (
    <AppShell
      title={isNew ? `New ${label}` : truncate(draft.title || "(untitled)", 40)}
      actions={
        <div className="flex items-center gap-2">
          {saveMutation.isPending && (
            <span className="text-sm text-[var(--text-muted)] animate-pulse">Saving…</span>
          )}
          {lastSavedRef.current && !saveMutation.isPending && (
            <span className="text-sm text-[var(--text-muted)]">
              Saved {formatRelativeTime(lastSavedRef.current.toISOString())}
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            icon={<Save size={14} />}
            onClick={() => saveMutation.mutate(undefined)}
            disabled={saveMutation.isPending}
          >
            Save Draft
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Globe size={14} />}
            onClick={() => saveMutation.mutate("publish")}
            disabled={saveMutation.isPending}
          >
            Publish
          </Button>
        </div>
      }
    >
      <div className="flex h-full overflow-hidden">
        {/* Main editor area */}
        <div className="flex-1 overflow-y-auto p-8">
          {isLoading ? (
            <div className="space-y-5 max-w-3xl mx-auto">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-5">
              {/* Back link */}
              <button
                onClick={() => navigate(backRoute)}
                className="text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors flex items-center gap-1"
              >
                ← Back to {label}s
              </button>

              {/* Title */}
              <input
                type="text"
                value={draft.title}
                onChange={(e) => patch("title", e.target.value)}
                placeholder={`${label} title…`}
                className="w-full text-2xl font-bold bg-transparent border-none outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-none"
              />

              {/* Slug row */}
              <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
                <span>Permalink:</span>
                <span className="text-[var(--text-secondary)]">{site?.url}/</span>
                <input
                  value={draft.slug}
                  onChange={(e) => patch("slug", e.target.value.replace(/[^a-z0-9-]/g, "-").toLowerCase())}
                  placeholder="post-slug"
                  className="bg-transparent border-b border-[var(--border-default)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[var(--text-primary)] px-1"
                />
              </div>

              {/* Divider */}
              <hr className="border-[var(--border-subtle)]" />

              {/* Formatting toolbar — only in HTML mode */}
              {!blockEditorMode && (
              <div className="flex items-center gap-0.5 px-1 py-1.5 bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-lg flex-wrap">
                <button title="Bold (Ctrl+B)" onClick={() => applyFormat("**", "**", "bold text")} className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"><Bold size={14} /></button>
                <button title="Italic" onClick={() => applyFormat("_", "_", "italic text")} className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"><Italic size={14} /></button>
                <span className="w-px h-4 bg-[var(--border-subtle)] mx-1" />
                <button title="Heading 1" onClick={() => insertLinePrefix("# ")} className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors text-xs font-bold leading-none">H1</button>
                <button title="Heading 2" onClick={() => insertLinePrefix("## ")} className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors text-xs font-bold leading-none">H2</button>
                <button title="Heading 3" onClick={() => insertLinePrefix("### ")} className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors text-xs font-bold leading-none">H3</button>
                <span className="w-px h-4 bg-[var(--border-subtle)] mx-1" />
                <button title="Blockquote" onClick={() => insertLinePrefix("> ")} className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"><Quote size={14} /></button>
                <button title="Inline code" onClick={() => applyFormat("`", "`", "code")} className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"><Code size={14} /></button>
                <button title="Horizontal rule" onClick={() => { patch("content", draft.content + "\n\n---\n\n"); }} className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"><Minus size={14} /></button>
                <span className="w-px h-4 bg-[var(--border-subtle)] mx-1" />
                <button title="Bullet list" onClick={() => insertLinePrefix("- ")} className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"><List size={14} /></button>
                <button title="Numbered list" onClick={() => insertLinePrefix("1. ")} className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"><ListOrdered size={14} /></button>
                <button title="Link" onClick={() => applyFormat("[", "](url)", "link text")} className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"><Link size={14} /></button>
              </div>
              )}

              {/* Editor mode + preview toolbar */}
              <div className="flex items-center gap-1.5 px-1">
                <button
                  onClick={() => setBlockEditorMode(true)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded text-xs transition-colors ${
                    blockEditorMode
                      ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--border-default)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  ⬢ Blocks
                </button>
                <button
                  onClick={() => setBlockEditorMode(false)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded text-xs transition-colors ${
                    !blockEditorMode
                      ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--border-default)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {"<>"} HTML
                </button>
                <span className="flex-1" />
                <button
                  title={previewMode ? "Edit" : "Preview"}
                  onClick={() => setPreviewMode((p) => !p)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded text-xs transition-colors ${
                    previewMode
                      ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--border-default)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {previewMode ? <EyeOff size={13} /> : <Eye size={13} />}
                  {previewMode ? "Edit" : "Preview"}
                </button>
              </div>

              {/* Content area */}
              {previewMode ? (
                <div
                  className="prose-preview min-h-[400px] px-1 py-2 text-[var(--text-primary)] text-base leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: previewHtml }}
                />
              ) : blockEditorMode ? (
                <GutenbergEditor
                  value={draft.content}
                  onChange={(html) => patch("content", html)}
                />
              ) : (
                <textarea
                  ref={contentRef}
                  value={draft.content}
                  onChange={(e) => patch("content", e.target.value)}
                  placeholder="Start writing…"
                  rows={24}
                  className="w-full bg-transparent border-none outline-none resize-y text-[var(--text-primary)] placeholder:text-[var(--text-muted)] text-base leading-relaxed font-mono"
                />
              )}

              {/* Excerpt */}
              <details className="group">
                <summary className="cursor-pointer text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] list-none flex items-center gap-1">
                  <ChevronDown size={14} className="group-open:rotate-180 transition-transform" />
                  Excerpt (optional)
                </summary>
                <textarea
                  value={draft.excerpt}
                  onChange={(e) => patch("excerpt", e.target.value)}
                  placeholder="Write a short excerpt…"
                  rows={3}
                  className="mt-2 w-full bg-[var(--bg-tertiary)] border border-[var(--border-default)] rounded-md p-3 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-y focus:outline-none focus:border-[var(--text-primary)]"
                />
              </details>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="w-72 shrink-0 border-l border-[var(--border-subtle)] overflow-y-auto bg-[var(--bg-secondary)]">
          <div className="p-6 space-y-6">
            {/* Status */}
            <div>
              <button
                onClick={() => setShowMeta(!showMeta)}
                className="w-full flex items-center justify-between text-sm font-medium text-[var(--text-muted)] uppercase tracking-wider mb-3"
              >
                Publish
                {showMeta ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              {showMeta && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-[var(--text-secondary)]">Status</span>
                    <select
                      value={draft.status}
                      onChange={(e) => patch("status", e.target.value as WPPostStatus)}
                      className="text-sm bg-[var(--bg-tertiary)] border border-[var(--border-default)] rounded h-9 px-2 text-[var(--text-primary)] focus:outline-none"
                    >
                      <option value="draft">Draft</option>
                      <option value="publish">Published</option>
                      <option value="private">Private</option>
                      <option value="pending">Pending Review</option>
                      <option value="future">Scheduled</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-[var(--text-secondary)]">Visibility</span>
                    <div className="flex items-center gap-1 text-sm text-[var(--text-muted)]">
                      {draft.status === "private" ? <Lock size={13} /> : <Globe size={13} />}
                      {draft.status === "private" ? "Private" : "Public"}
                    </div>
                  </div>
                  <div className="pt-1">
                    <Badge variant={statusToBadgeVariant(draft.status)}>{draft.status}</Badge>
                  </div>
                </div>
              )}
            </div>

            {/* Categories (posts only) */}
            {postType === "post" && (
              <div>
                <p className="text-sm font-medium text-[var(--text-muted)] uppercase tracking-wider mb-3 flex items-center gap-1">
                  <FileText size={13} /> Categories
                </p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {categoriesQ.isLoading ? (
                    <Skeleton className="h-4 w-full" />
                  ) : (
                    categoriesQ.data?.map((cat) => (
                      <label key={cat.id} className="flex items-center gap-2 text-sm text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)]">
                        <input
                          type="checkbox"
                          checked={draft.categoryIds.includes(cat.id)}
                          onChange={(e) => {
                            patch(
                              "categoryIds",
                              e.target.checked
                                ? [...draft.categoryIds, cat.id]
                                : draft.categoryIds.filter((c) => c !== cat.id)
                            );
                          }}
                          className="accent-white"
                        />
                        {cat.name}
                      </label>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Tags (posts only) */}
            {postType === "post" && (
              <div>
                <p className="text-sm font-medium text-[var(--text-muted)] uppercase tracking-wider mb-3 flex items-center gap-1">
                  <Tag size={13} /> Tags
                </p>
                <div className="flex flex-wrap gap-1 mb-2">
                  {draft.tagIds.map((tid) => {
                    const t = tagsQ.data?.find((x) => x.id === tid);
                    return (
                      <span
                        key={tid}
                        className="flex items-center gap-1 px-2 py-0.5 rounded-full text-sm bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-secondary)]"
                      >
                        {t?.name ?? tid}
                        <button
                          onClick={() => patch("tagIds", draft.tagIds.filter((x) => x !== tid))}
                          className="text-[var(--text-muted)] hover:text-[var(--status-red)]"
                        >
                          <X size={11} />
                        </button>
                      </span>
                    );
                  })}
                </div>
                <input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={handleTagInputKeyDown}
                  placeholder="Add tag, Enter to confirm…"
                  className="w-full h-9 px-3 rounded text-sm bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)]"
                />
              </div>
            )}

            {/* Featured image placeholder */}
            <div>
              <p className="text-sm font-medium text-[var(--text-muted)] uppercase tracking-wider mb-3 flex items-center gap-1">
                <Image size={13} /> Featured Image
              </p>
              {draft.featuredMediaId ? (
                <div className="flex items-center gap-2">
                  <span className="text-sm text-[var(--text-secondary)]">Media #{draft.featuredMediaId}</span>
                  <button
                    onClick={() => patch("featuredMediaId", null)}
                    className="text-sm text-[var(--status-red)] hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <button
                  className="w-full h-20 rounded-md border-2 border-dashed border-[var(--border-default)] text-sm text-[var(--text-muted)] hover:border-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors"
                  onClick={() => navigate("/media")}
                >
                  Set featured image
                </button>
              )}
            </div>

            {/* Revisions */}
            {!isNew && (
              <div>
                <p className="text-sm font-medium text-[var(--text-muted)] uppercase tracking-wider mb-3 flex items-center gap-1">
                  <RotateCcw size={13} /> Revisions
                </p>
                <button className="text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                  View revision history
                </button>
              </div>
            )}

            {/* Word count */}
            <div className="pt-3 border-t border-[var(--border-subtle)] text-sm text-[var(--text-muted)]">
              <div className="flex justify-between">
                <span>Words</span>
                <span>{stripHtml(draft.content).split(/\s+/).filter(Boolean).length}</span>
              </div>
              <div className="flex justify-between mt-2">
                <span>Characters</span>
                <span>{stripHtml(draft.content).length}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
