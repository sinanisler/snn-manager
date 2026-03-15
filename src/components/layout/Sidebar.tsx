import { Link, useLocation } from "react-router-dom";
import { cn } from "../../lib/utils";
import { useSiteStore } from "../../store/sites";
import { useSessionStore } from "../../store/session";
import { auth, wpRequest } from "../../api/client";
import { useToast } from "../ui/Toast";
import { useQuery } from "@tanstack/react-query";
import type { WPPostType, WPTaxonomy } from "../../types/wordpress";
import {
  LayoutDashboard,
  FileText,
  Image,
  MessageSquare,
  Users,
  Tag,
  Settings,
  ShoppingBag,
  ShoppingCart,
  UserCheck,
  Ticket,
  BarChart2,
  Lock,
  Plus,
  Globe,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  Package,
  Layers,
  Menu as MenuIcon,
  Compass,
  FileCode2,
  PanelLeft,
  Palette,
  Puzzle,
  LayoutGrid,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";

// Built-in WP post types to exclude from custom CPT list
const BUILTIN_TYPES = new Set([
  "post", "page", "attachment", "revision", "nav_menu_item",
  "custom_css", "customize_changeset", "oembed_cache", "user_request",
  "wp_block", "wp_template", "wp_template_part", "wp_global_styles",
  "wp_navigation", "wp_font_family", "wp_font_face",
]);

// Built-in taxonomies to exclude from custom taxonomy list
const BUILTIN_TAXONOMIES = new Set(["category", "post_tag", "post_format", "nav_menu", "link_category"]);

export function Sidebar() {
  const location = useLocation();
  const { sites, activeSiteId, setActiveSite, setCapabilities } = useSiteStore();
  const activeSite = sites.find((s) => s.id === activeSiteId);
  const capsMap = useSiteStore((s) => s.capabilities);
  const caps = activeSiteId ? capsMap[activeSiteId] : undefined;
  const { setLocked } = useSessionStore();
  const { toast } = useToast();
  const [sitesOpen, setSitesOpen] = useState(false);
  const [postsOpen, setPostsOpen] = useState(true);
  const [pagesOpen, setPagesOpen] = useState(false);
  const [openCpts, setOpenCpts] = useState<Record<string, boolean>>({});

  const isActive = (path: string) => location.pathname === path;
  const isUnder = (path: string) => location.pathname.startsWith(path);

  // Auto-fetch custom post types + taxonomies when a site is active
  useQuery({
    queryKey: ["site-types", activeSiteId],
    enabled: !!activeSite,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      // Fetch post types
      const typesRaw = await wpRequest<Record<string, WPPostType & { visibility?: { show_ui?: boolean } }>>({
        site: activeSite!,
        method: "GET",
        endpoint: "wp-json/wp/v2/types",
        queryParams: [["context", "view"]],
      });
      const customPostTypes = Object.values(typesRaw).filter(
        (t) => !BUILTIN_TYPES.has(t.slug) && t.rest_base
      );

      // Fetch taxonomies
      const taxRaw = await wpRequest<Record<string, WPTaxonomy>>({
        site: activeSite!,
        method: "GET",
        endpoint: "wp-json/wp/v2/taxonomies",
        queryParams: [["context", "view"]],
      });
      const customTaxonomies = Object.values(taxRaw).filter(
        (t) => !BUILTIN_TAXONOMIES.has(t.slug) && t.rest_base
      );

      setCapabilities(activeSiteId!, {
        ...(caps ?? { hasWooCommerce: false, namespaces: [] }),
        customPostTypes,
        customTaxonomies,
      });
      return { customPostTypes, customTaxonomies };
    },
  });

  async function handleLock() {
    try {
      await auth.lockApp();
      setLocked(true);
    } catch {
      toast({ type: "error", title: "Failed to lock app" });
    }
  }

  const cpts = caps?.customPostTypes ?? [];
  const customTaxonomies = caps?.customTaxonomies ?? [];

  // Taxonomies for built-in Posts
  const postTaxonomies = customTaxonomies.filter((t) => t.types.includes("post"));
  // Taxonomies for Pages (rarely, but possible)
  const pageTaxonomies = customTaxonomies.filter((t) => t.types.includes("page") && !t.types.includes("post"));

  return (
    <aside
      className="flex flex-col shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
      style={{ width: "var(--sidebar-width)" }}
    >
      {/* Logo */}
      <div className="px-5 py-4 border-b border-[var(--border-subtle)]">
        <Link to="/home" className="flex items-center gap-3 hover:opacity-80 transition-opacity">
          <div className="w-8 h-8 bg-[var(--accent)] rounded-md flex items-center justify-center shrink-0">
            <Globe size={16} className="text-[var(--text-inverse)]" />
          </div>
          <p className="text-sm font-semibold text-[var(--text-primary)] truncate leading-tight">
            SNN WP Manager
          </p>
        </Link>
      </div>

      {/* Site switcher */}
      <div className="px-3 py-3 border-b border-[var(--border-subtle)]">
        <button
          onClick={() => setSitesOpen(!sitesOpen)}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md hover:bg-[var(--bg-hover)] transition-colors text-left"
        >
          <div className="w-2 h-2 rounded-full bg-[var(--status-green)] shrink-0" />
          <span className="text-sm text-[var(--text-primary)] flex-1 truncate">
            {activeSite?.name || activeSite?.url || "No site selected"}
          </span>
          <ChevronDown
            size={13}
            className={cn("text-[var(--text-muted)] transition-transform shrink-0", sitesOpen && "rotate-180")}
          />
        </button>
        {sitesOpen && (
          <div className="mt-1 flex flex-col gap-0.5">
            {sites.map((site) => (
              <button
                key={site.id}
                onClick={() => { setActiveSite(site.id); setSitesOpen(false); }}
                className={cn(
                  "w-full text-left px-3 py-2 rounded text-sm truncate transition-colors",
                  site.id === activeSiteId
                    ? "text-[var(--text-primary)] bg-[var(--bg-active)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                )}
              >
                {site.name || site.url}
              </button>
            ))}
            <Link
              to="/onboarding/url"
              onClick={() => setSitesOpen(false)}
              className="flex items-center gap-2 px-3 py-2 rounded text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <Plus size={13} />
              Add site
            </Link>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 flex flex-col gap-0.5">
        {activeSiteId ? (
          <>
            {/* Dashboard */}
            <NavItem to="/dashboard" icon={LayoutDashboard} label="Dashboard" active={isActive("/dashboard")} />

            {/* Posts (expandable) */}
            <SectionGroup
              icon={FileText}
              label="Posts"
              open={postsOpen || isUnder("/posts") || isUnder("/taxonomy/categories") || isUnder("/taxonomy/tags")}
              onToggle={() => setPostsOpen((p) => !p)}
              active={isUnder("/posts") || isUnder("/taxonomy/categories") || isUnder("/taxonomy/tags")}
            >
              <SubItem to="/posts" label="All Posts" active={isActive("/posts")} />
              <SubItem to="/posts/new" label="Add New" active={isActive("/posts/new")} icon={<Plus size={12} />} />
              <SubItem to="/taxonomy/categories" label="Categories" active={isUnder("/taxonomy/categories")} icon={<FolderOpen size={12} />} />
              <SubItem to="/taxonomy/tags" label="Tags" active={isUnder("/taxonomy/tags")} icon={<Tag size={12} />} />
              {postTaxonomies.map((tax) => (
                <SubItem
                  key={tax.slug}
                  to={`/taxonomy/${tax.slug}`}
                  label={tax.name}
                  active={isUnder(`/taxonomy/${tax.slug}`)}
                  icon={<Tag size={12} />}
                />
              ))}
            </SectionGroup>

            {/* Pages (expandable) */}
            <SectionGroup
              icon={FileText}
              label="Pages"
              open={pagesOpen || isUnder("/pages")}
              onToggle={() => setPagesOpen((p) => !p)}
              active={isUnder("/pages")}
            >
              <SubItem to="/pages" label="All Pages" active={isActive("/pages")} />
              <SubItem to="/pages/new" label="Add New" active={isActive("/pages/new")} icon={<Plus size={12} />} />
              {pageTaxonomies.map((tax) => (
                <SubItem
                  key={tax.slug}
                  to={`/taxonomy/${tax.slug}`}
                  label={tax.name}
                  active={isUnder(`/taxonomy/${tax.slug}`)}
                  icon={<Tag size={12} />}
                />
              ))}
            </SectionGroup>

            {/* Custom Post Types */}
            {cpts.map((cpt) => {
              const cptTaxonomies = customTaxonomies.filter(
                (t) => t.types.includes(cpt.slug) && !BUILTIN_TAXONOMIES.has(t.slug)
              );
              const cptPath = `/cpt/${cpt.slug}`;
              const isOpen = openCpts[cpt.slug] ?? isUnder(cptPath);
              return (
                <SectionGroup
                  key={cpt.slug}
                  icon={Package}
                  label={cpt.name}
                  open={isOpen || isUnder(cptPath)}
                  onToggle={() => setOpenCpts((prev) => ({ ...prev, [cpt.slug]: !isOpen }))}
                  active={isUnder(cptPath)}
                >
                  <SubItem to={cptPath} label={`All ${cpt.name}`} active={isActive(cptPath)} />
                  <SubItem to={`${cptPath}/new`} label="Add New" active={isActive(`${cptPath}/new`)} icon={<Plus size={12} />} />
                  {cptTaxonomies.map((tax) => (
                    <SubItem
                      key={tax.slug}
                      to={`/taxonomy/${tax.slug}`}
                      label={tax.name}
                      active={isUnder(`/taxonomy/${tax.slug}`)}
                      icon={<Layers size={12} />}
                    />
                  ))}
                </SectionGroup>
              );
            })}

            {/* Divider */}
            <div className="my-1.5 border-t border-[var(--border-subtle)]" />

            <NavItem to="/media" icon={Image} label="Media" active={isUnder("/media")} />
            <NavItem to="/comments" icon={MessageSquare} label="Comments" active={isUnder("/comments")} />
            <NavItem to="/users" icon={Users} label="Users" active={isUnder("/users")} />

            <div className="my-1.5 border-t border-[var(--border-subtle)]" />

            <NavItem to="/settings/site" icon={Settings} label="Settings" active={isUnder("/settings")} />

            {/* Structure */}
            <div className="mt-3 mb-1 px-3">
              <span className="text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">Structure</span>
            </div>
            <NavItem to="/menus" icon={MenuIcon} label="Menus" active={isUnder("/menus")} />
            <NavItem to="/navigation" icon={Compass} label="Navigation" active={isUnder("/navigation")} />
            <NavItem to="/templates" icon={FileCode2} label="Templates" active={isUnder("/templates")} />
            <NavItem to="/widgets" icon={PanelLeft} label="Widgets" active={isUnder("/widgets")} />

            {/* Appearance */}
            <div className="mt-3 mb-1 px-3">
              <span className="text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">Appearance</span>
            </div>
            <NavItem to="/themes" icon={Palette} label="Themes" active={isUnder("/themes")} />
            <NavItem to="/plugins" icon={Puzzle} label="Plugins" active={isUnder("/plugins")} />
            <NavItem to="/patterns" icon={LayoutGrid} label="Patterns" active={isUnder("/patterns")} />

            {/* System */}
            <div className="mt-3 mb-1 px-3">
              <span className="text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">System</span>
            </div>
            <NavItem to="/site-health" icon={ShieldCheck} label="Site Health" active={isUnder("/site-health")} />

            {/* WooCommerce */}
            {caps?.hasWooCommerce && (
              <>
                <div className="mt-3 mb-1 px-3">
                  <span className="text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                    WooCommerce
                  </span>
                </div>
                <NavItem to="/woocommerce/products" icon={ShoppingBag} label="Products" active={isUnder("/woocommerce/products")} />
                <NavItem to="/woocommerce/orders" icon={ShoppingCart} label="Orders" active={isUnder("/woocommerce/orders")} />
                <NavItem to="/woocommerce/customers" icon={UserCheck} label="Customers" active={isUnder("/woocommerce/customers")} />
                <NavItem to="/woocommerce/coupons" icon={Ticket} label="Coupons" active={isUnder("/woocommerce/coupons")} />
                <NavItem to="/woocommerce/reports" icon={BarChart2} label="Reports" active={isUnder("/woocommerce/reports")} />
              </>
            )}
          </>
        ) : (
          <div className="px-3 py-6 text-sm text-[var(--text-muted)] text-center">
            <p>No site connected.</p>
            <Link to="/onboarding/url" className="text-[var(--text-primary)] underline mt-2 block">
              Add your first site
            </Link>
          </div>
        )}
      </nav>

      {/* Footer */}
      <div className="px-3 py-3 border-t border-[var(--border-subtle)] flex items-center gap-2">
        <button
          onClick={handleLock}
          title="Lock app (Ctrl+L)"
          className="flex items-center gap-2 px-3 py-2.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors flex-1 text-sm"
        >
          <Lock size={15} />
          Lock
        </button>
        <Link
          to="/settings/app"
          className="p-2.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
          title="Preferences"
        >
          <Settings size={15} />
        </Link>
      </div>
    </aside>
  );
}

function NavItem({
  to,
  icon: Icon,
  label,
  active,
}: {
  to: string;
  icon: React.FC<{ size?: number; className?: string }>;
  label: string;
  active: boolean;
}) {
  return (
    <Link
      to={to}
      className={cn(
        "flex items-center gap-2.5 px-3 py-[2px] rounded-md text-sm transition-all",
        active
          ? "bg-[var(--bg-active)] text-[var(--text-primary)] font-medium"
          : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      )}
    >
      <Icon size={15} />
      <span>{label}</span>
    </Link>
  );
}

function SectionGroup({
  icon: Icon,
  label,
  open,
  onToggle,
  active,
  children,
}: {
  icon: React.FC<{ size?: number; className?: string }>;
  label: string;
  open: boolean;
  onToggle: () => void;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <button
        onClick={onToggle}
        className={cn(
          "w-full flex items-center gap-2.5 px-3 py-[2px] rounded-md text-sm transition-all text-left",
          active
            ? "text-[var(--text-primary)] font-medium"
            : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        )}
      >
        <Icon size={15} className="shrink-0" />
        <span className="flex-1">{label}</span>
        {open ? <ChevronDown size={13} className="text-[var(--text-muted)]" /> : <ChevronRight size={13} className="text-[var(--text-muted)]" />}
      </button>
      {open && (
        <div className="ml-3 pl-4 border-l border-[var(--border-subtle)] flex flex-col gap-0.5 mt-0.5 mb-0.5">
          {children}
        </div>
      )}
    </div>
  );
}

function SubItem({
  to,
  label,
  active,
  icon,
}: {
  to: string;
  label: string;
  active: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <Link
      to={to}
      className={cn(
        "flex items-center gap-2 px-2.5 py-2 rounded-md text-sm transition-all",
        active
          ? "text-[var(--text-primary)] font-medium bg-[var(--bg-active)]"
          : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      )}
    >
      {icon && <span className="text-[var(--text-muted)]">{icon}</span>}
      {label}
    </Link>
  );
}
