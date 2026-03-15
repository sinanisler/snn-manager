import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSiteStore } from "../../store/sites";
import { wpRequest, wpRequestPaginated } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { SkeletonCard } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { formatRelativeTime } from "../../lib/utils";
import type { WPMedia } from "../../types/wordpress";
import {
  Upload,
  Trash2,
  Search,
  Copy,
  ChevronLeft,
  ChevronRight,
  Image,
  FileText,
  Video,
  Music,
  File,
  Save,
} from "lucide-react";

type MediaFilter = "all" | "image" | "video" | "audio" | "application";

function mediaIcon(mime: string) {
  if (mime.startsWith("image/")) return <Image size={20} className="text-[var(--text-muted)]" />;
  if (mime.startsWith("video/")) return <Video size={20} className="text-[var(--text-muted)]" />;
  if (mime.startsWith("audio/")) return <Music size={20} className="text-[var(--text-muted)]" />;
  if (mime.includes("pdf") || mime.includes("document")) return <FileText size={20} className="text-[var(--text-muted)]" />;
  return <File size={20} className="text-[var(--text-muted)]" />;
}

function formatBytes(bytes: number): string {
  if (!bytes) return "–";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export function MediaScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [filter, setFilter] = useState<MediaFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<WPMedia | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAlt, setEditAlt] = useState("");
  const [editCaption, setEditCaption] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const PER_PAGE = 24;

  // sync edit fields when selection changes
  useEffect(() => {
    if (selected) {
      setEditTitle(selected.title.raw ?? selected.title.rendered ?? "");
      setEditAlt(selected.alt_text ?? "");
      setEditCaption(selected.caption.raw ?? "");
      setEditDesc(selected.description.raw ?? "");
    }
  }, [selected?.id]);

  const params: Array<[string, string]> = [
    ["per_page", String(PER_PAGE)],
    ["page", String(page)],
    ["_fields", "id,title,source_url,mime_type,alt_text,caption,description,date,media_details,link"],
  ];
  if (filter !== "all") params.push(["media_type", filter]);
  if (search) params.push(["search", search]);

  const mediaQ = useQuery({
    queryKey: ["media", site?.id, filter, search, page],
    enabled: !!site,
    queryFn: () =>
      wpRequestPaginated<WPMedia>({
        site: site!,
        method: "GET",
        endpoint: "wp-json/wp/v2/media",
        queryParams: params,
      }),
    placeholderData: (prev) => prev,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Record<string, unknown> }) =>
      wpRequest<WPMedia>({
        site: site!,
        method: "PUT",
        endpoint: `wp-json/wp/v2/media/${id}`,
        body: data,
      }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["media", site?.id] });
      setSelected(updated);
      toast({ type: "success", title: "Changes saved" });
    },
    onError: (err: Error) => toast({ type: "error", title: "Save failed", description: err.message }),
  });

  const deleteMutation = useMutation({
    mutationFn: (mediaId: number) =>
      wpRequest({
        site: site!,
        method: "DELETE",
        endpoint: `wp-json/wp/v2/media/${mediaId}`,
        queryParams: [["force", "true"]],
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["media", site?.id] });
      setSelected(null);
      toast({ type: "success", title: "File deleted" });
    },
    onError: (err: Error) => toast({ type: "error", title: "Delete failed", description: err.message }),
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const arrayBuffer = await file.arrayBuffer();
      const bytes = Array.from(new Uint8Array(arrayBuffer));
      const { invoke } = await import("@tauri-apps/api/core");
      return invoke<WPMedia>("wp_upload_media", {
        siteId: site!.id,
        filename: file.name,
        mimeType: file.type,
        bytes,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["media", site?.id] });
      toast({ type: "success", title: "Upload complete" });
    },
    onError: (err: Error) => toast({ type: "error", title: "Upload failed", description: err.message }),
  });

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    files.forEach((f) => uploadMutation.mutate(f));
    e.target.value = "";
  }

  const filterTabs: { label: string; value: MediaFilter }[] = [
    { label: "All", value: "all" },
    { label: "Images", value: "image" },
    { label: "Videos", value: "video" },
    { label: "Audio", value: "audio" },
    { label: "Documents", value: "application" },
  ];

  const total = mediaQ.data?.total ?? 0;
  const totalPages = mediaQ.data?.totalPages ?? 1;
  const items = mediaQ.data?.data ?? [];

  return (
    <AppShell
      title="Media"
      actions={
        <>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
            className="hidden"
            onChange={handleFileChange}
          />
          <Button
            variant="primary"
            size="sm"
            icon={<Upload size={14} />}
            onClick={() => fileInputRef.current?.click()}
            loading={uploadMutation.isPending}
          >
            Upload
          </Button>
        </>
      }
    >
      <div className="flex h-full overflow-hidden">
        {/* Main grid area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Filters */}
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

          {/* Search + info */}
          <div className="flex items-center gap-3 px-6 py-4 border-b border-[var(--border-subtle)]">
            <div className="relative flex-1 max-w-sm">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                placeholder="Search media…"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                className="w-full h-10 pl-10 pr-4 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] focus:ring-1 focus:ring-[var(--text-primary)]"
              />
            </div>
            <span className="text-sm text-[var(--text-muted)]">{total} files</span>
          </div>

          {/* Grid */}
          <div className="flex-1 overflow-y-auto p-4">
            {mediaQ.isLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {Array.from({ length: 12 }).map((_, i) => (
                  <SkeletonCard key={i} />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-28">
                <Image size={44} className="text-[var(--text-muted)] mb-4" />
                <p className="text-[var(--text-secondary)] text-base mb-2">No media found</p>
                <p className="text-[var(--text-muted)] text-sm mb-6">Upload files to your library</p>
                <Button variant="primary" size="sm" onClick={() => fileInputRef.current?.click()}>
                  Upload
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {items.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setSelected(selected?.id === item.id ? null : item)}
                    className={`group relative rounded-lg overflow-hidden border-2 transition-all aspect-square bg-[var(--bg-tertiary)] ${
                      selected?.id === item.id
                        ? "border-[var(--text-primary)] ring-2 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-primary)]"
                        : "border-[var(--border-subtle)] hover:border-[var(--border-default)]"
                    }`}
                  >
                    {item.mime_type.startsWith("image/") ? (
                      <img
                        src={item.source_url}
                        alt={item.alt_text || item.title.rendered}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-1 p-2">
                        {mediaIcon(item.mime_type)}
                        <span className="text-xs text-[var(--text-muted)] text-center break-all leading-tight">
                          {item.title.rendered.slice(0, 20)}
                        </span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <span className="text-white text-xs">Select</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] shrink-0">
              <span className="text-sm text-[var(--text-muted)]">
                Page {page} of {totalPages}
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

        {/* Detail panel */}
        {selected && (
          <div className="w-80 shrink-0 border-l border-[var(--border-subtle)] overflow-y-auto bg-[var(--bg-secondary)] p-5 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-medium text-[var(--text-primary)]">Attachment details</h3>
              <button
                onClick={() => setSelected(null)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] text-lg leading-none"
              >
                ✕
              </button>
            </div>

            {selected.mime_type.startsWith("image/") && (
              <img
                src={selected.source_url}
                alt={selected.alt_text || selected.title.rendered}
                className="w-full rounded-md"
              />
            )}

            <div className="space-y-4 text-sm">
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">Title</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">Alt text</label>
                <input
                  type="text"
                  value={editAlt}
                  onChange={(e) => setEditAlt(e.target.value)}
                  placeholder="Describe the image for screen readers…"
                  className="w-full px-3 py-2 rounded-md bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] text-sm placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">Caption</label>
                <textarea
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 rounded-md bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] text-sm resize-y focus:outline-none focus:border-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">Description</label>
                <textarea
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 rounded-md bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] text-sm resize-y focus:outline-none focus:border-[var(--text-primary)]"
                />
              </div>
              <hr className="border-[var(--border-subtle)]" />
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Type</span>
                <span className="text-[var(--text-secondary)]">{selected.mime_type}</span>
              </div>
              {selected.media_details?.width && (
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Dimensions</span>
                  <span className="text-[var(--text-secondary)]">
                    {selected.media_details.width}×{selected.media_details.height}
                  </span>
                </div>
              )}
              {selected.media_details?.filesize && (
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Size</span>
                  <span className="text-[var(--text-secondary)]">{formatBytes(selected.media_details.filesize)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Uploaded</span>
                <span className="text-[var(--text-secondary)]">{formatRelativeTime(selected.date)}</span>
              </div>
            </div>

            <div className="space-y-3">
              <Button
                variant="primary"
                size="sm"
                className="w-full"
                icon={<Save size={14} />}
                loading={updateMutation.isPending}
                onClick={() =>
                  updateMutation.mutate({
                    id: selected.id,
                    data: {
                      title: editTitle,
                      alt_text: editAlt,
                      caption: editCaption,
                      description: editDesc,
                    },
                  })
                }
              >
                Save changes
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                icon={<Copy size={14} />}
                onClick={() => {
                  navigator.clipboard.writeText(selected.source_url);
                  toast({ type: "success", title: "URL copied" });
                }}
              >
                Copy URL
              </Button>
              <Button
                variant="danger"
                size="sm"
                className="w-full"
                icon={<Trash2 size={14} />}
                onClick={() => deleteMutation.mutate(selected.id)}
                loading={deleteMutation.isPending}
              >
                Delete Permanently
              </Button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
