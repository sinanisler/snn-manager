import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useSiteStore } from "../../store/sites";
import { wpRequest, keychain } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/Button";
import { Skeleton } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import type { WPSettings } from "../../types/wordpress";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Save, RefreshCw, Trash2, AlertTriangle } from "lucide-react";

interface SiteForm {
  title: string;
  description: string;
  url: string;
  email: string;
  timezone: string;
  date_format: string;
  time_format: string;
  start_of_week: number;
  posts_per_page: number;
  default_comment_status: string;
  default_ping_status: string;
  language: string;
}

const EMPTY: SiteForm = {
  title: "",
  description: "",
  url: "",
  email: "",
  timezone: "UTC",
  date_format: "F j, Y",
  time_format: "g:i a",
  start_of_week: 1,
  posts_per_page: 10,
  default_comment_status: "open",
  default_ping_status: "open",
  language: "",
};

export function SiteSettingsScreen() {
  const site = useSiteStore((s) => s.sites.find((x) => x.id === s.activeSiteId));
  const { removeSite, sites } = useSiteStore();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<SiteForm>(EMPTY);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleRemoveSite() {
    if (!site) return;
    setDeleting(true);
    try {
      // Delete the stored keychain credential so no orphaned secrets remain
      await keychain.delete(site.id);
    } catch {
      // Credential may already be gone — proceed anyway
    }
    // Remove from store (clears capabilities too)
    removeSite(site.id);
    // Purge all cached queries for this site
    queryClient.removeQueries();
    toast({ type: "success", title: `"${site.name}" removed` });
    // Navigate: if other sites remain the store already switched activeSiteId;
    // otherwise go back to onboarding
    const remaining = sites.filter((s) => s.id !== site.id);
    navigate(remaining.length > 0 ? "/dashboard" : "/onboarding/url", { replace: true });
  }

  const settingsQ = useQuery({
    queryKey: ["site-settings", site?.id],
    enabled: !!site,
    queryFn: () => wpRequest<WPSettings>({ site: site!, method: "GET", endpoint: "wp-json/wp/v2/settings" }),
  });

  useEffect(() => {
    if (settingsQ.data) {
      const s = settingsQ.data;
      setForm({
        title: s.title ?? "",
        description: s.description ?? "",
        url: s.url ?? "",
        email: s.email ?? "",
        timezone: s.timezone ?? "UTC",
        date_format: s.date_format ?? "F j, Y",
        time_format: s.time_format ?? "g:i a",
        start_of_week: s.start_of_week ?? 1,
        posts_per_page: s.posts_per_page ?? 10,
        default_comment_status: s.default_comment_status ?? "open",
        default_ping_status: s.default_ping_status ?? "open",
        language: s.language ?? "",
      });
    }
  }, [settingsQ.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      wpRequest({ site: site!, method: "PUT", endpoint: "wp-json/wp/v2/settings", body: form as unknown as Record<string, unknown> }),
    onSuccess: () => toast({ type: "success", title: "Settings saved" }),
    onError: (err: Error) => toast({ type: "error", title: "Save failed", description: err.message }),
  });

  function patch<K extends keyof SiteForm>(key: K, value: SiteForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  return (
    <AppShell
      title="Site Settings"
      actions={
        <Button
          variant="primary"
          size="sm"
          icon={<Save size={14} />}
          onClick={() => saveMutation.mutate()}
          loading={saveMutation.isPending}
        >
          Save Changes
        </Button>
      }
    >
      <div className="max-w-2xl mx-auto p-8 space-y-10">
        {settingsQ.isLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}
          </div>
        ) : settingsQ.isError ? (
          <div className="text-center py-14">
            <p className="text-[var(--status-red)] text-base mb-3">Failed to load site settings</p>
            <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={() => settingsQ.refetch()}>Retry</Button>
          </div>
        ) : (
          <>
            {/* General */}
            <section>
              <h2 className="text-base font-semibold text-[var(--text-primary)] mb-5 pb-2 border-b border-[var(--border-subtle)]">General</h2>
              <div className="space-y-5">
                <Field label="Site Title" required>
                  <input value={form.title} onChange={(e) => patch("title", e.target.value)} className={inputCls} />
                </Field>
                <Field label="Tagline">
                  <input value={form.description} onChange={(e) => patch("description", e.target.value)} className={inputCls} placeholder="In a few words, explain what this site is about." />
                </Field>
                <Field label="Admin Email" required>
                  <input type="email" value={form.email} onChange={(e) => patch("email", e.target.value)} className={inputCls} />
                </Field>
                <Field label="Language">
                  <input value={form.language} onChange={(e) => patch("language", e.target.value)} className={inputCls} placeholder="en_US" />
                </Field>
              </div>
            </section>

            {/* Reading */}
            <section>
              <h2 className="text-base font-semibold text-[var(--text-primary)] mb-5 pb-2 border-b border-[var(--border-subtle)]">Reading</h2>
              <div className="space-y-5">
                <Field label="Posts per page">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={form.posts_per_page}
                    onChange={(e) => patch("posts_per_page", Number(e.target.value))}
                    className={inputCls + " w-28"}
                  />
                </Field>
              </div>
            </section>

            {/* Discussion */}
            <section>
              <h2 className="text-base font-semibold text-[var(--text-primary)] mb-5 pb-2 border-b border-[var(--border-subtle)]">Discussion</h2>
              <div className="space-y-5">
                <Field label="Default comment status">
                  <select value={form.default_comment_status} onChange={(e) => patch("default_comment_status", e.target.value)} className={selectCls}>
                    <option value="open">Open</option>
                    <option value="closed">Closed</option>
                  </select>
                </Field>
                <Field label="Default ping status">
                  <select value={form.default_ping_status} onChange={(e) => patch("default_ping_status", e.target.value)} className={selectCls}>
                    <option value="open">Open</option>
                    <option value="closed">Closed</option>
                  </select>
                </Field>
              </div>
            </section>

            {/* Date/Time */}
            <section>
              <h2 className="text-base font-semibold text-[var(--text-primary)] mb-5 pb-2 border-b border-[var(--border-subtle)]">Date & Time</h2>
              <div className="space-y-5">
                <Field label="Timezone">
                  <input value={form.timezone} onChange={(e) => patch("timezone", e.target.value)} className={inputCls} placeholder="UTC, America/New_York…" />
                </Field>
                <Field label="Date format">
                  <input value={form.date_format} onChange={(e) => patch("date_format", e.target.value)} className={inputCls} placeholder="F j, Y" />
                </Field>
                <Field label="Time format">
                  <input value={form.time_format} onChange={(e) => patch("time_format", e.target.value)} className={inputCls} placeholder="g:i a" />
                </Field>
                <Field label="Week starts on">
                  <select value={form.start_of_week} onChange={(e) => patch("start_of_week", Number(e.target.value))} className={selectCls}>
                    {days.map((d, i) => <option key={i} value={i}>{d}</option>)}
                  </select>
                </Field>
              </div>
            </section>
          </>
        )}

        {/* ── Danger Zone ─────────────────────────────────────── */}
        <section>
          <h2 className="text-base font-semibold pb-2 border-b mb-5" style={{ color: "var(--status-red)", borderColor: "color-mix(in srgb, var(--status-red) 25%, transparent)" }}>
            Danger Zone
          </h2>

          {!confirmDelete ? (
            <div className="flex items-start justify-between gap-4 p-5 rounded-xl border" style={{ borderColor: "color-mix(in srgb, var(--status-red) 20%, transparent)", background: "var(--status-red-bg)" }}>
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">Remove this site</p>
                <p className="text-sm text-[var(--text-muted)] mt-0.5">
                  Removes <strong className="text-[var(--text-primary)]">{site?.name || site?.url}</strong> from the app and permanently deletes the stored App Password from the OS keychain. Your live WordPress site is not affected.
                </p>
              </div>
              <Button
                variant="danger"
                size="sm"
                icon={<Trash2 size={14} />}
                onClick={() => setConfirmDelete(true)}
                className="shrink-0"
              >
                Remove site
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-4 p-5 rounded-xl border" style={{ borderColor: "color-mix(in srgb, var(--status-red) 40%, transparent)", background: "var(--status-red-bg)" }}>
              <div className="flex items-start gap-3">
                <AlertTriangle size={18} className="text-[var(--status-red)] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">Are you absolutely sure?</p>
                  <p className="text-sm text-[var(--text-muted)] mt-0.5">
                    This will remove <strong className="text-[var(--text-primary)]">{site?.name || site?.url}</strong> and delete the stored App Password from your OS keychain. This cannot be undone.
                  </p>
                </div>
              </div>
              <div className="flex gap-2 justify-end">
                <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)} disabled={deleting}>
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  icon={<Trash2 size={14} />}
                  loading={deleting}
                  onClick={handleRemoveSite}
                >
                  Yes, remove site
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

const inputCls = "h-11 px-4 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] focus:ring-1 focus:ring-[var(--text-primary)] transition-colors w-full";
const selectCls = "h-11 px-4 rounded-md text-base bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--text-primary)]";

function Field({ label, children, required }: { label: string; children: React.ReactNode; required?: boolean }) {
  return (
    <div className="flex items-start gap-5">
      <label className="w-44 shrink-0 pt-2.5 text-sm text-[var(--text-secondary)]">
        {label}{required && <span className="text-[var(--status-red)] ml-0.5">*</span>}
      </label>
      <div className="flex-1">{children}</div>
    </div>
  );
}
