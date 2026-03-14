import { Link, useLocation } from "react-router-dom";
import { cn } from "../../lib/utils";
import { useSiteStore } from "../../store/sites";
import { useSessionStore } from "../../store/session";
import { auth } from "../../api/client";
import { useToast } from "../ui/Toast";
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
} from "lucide-react";
import { useState } from "react";

export function Sidebar() {
  const location = useLocation();
  const { sites, activeSiteId, setActiveSite } = useSiteStore();
  const activeSite = sites.find((s) => s.id === activeSiteId);
  const capsMap = useSiteStore((s) => s.capabilities);
  const caps = activeSiteId ? capsMap[activeSiteId] : undefined;
  const { setLocked } = useSessionStore();
  const { toast } = useToast();
  const [sitesOpen, setSitesOpen] = useState(false);

  const isActive = (path: string) => location.pathname.startsWith(path);

  async function handleLock() {
    try {
      await auth.lockApp();
      setLocked(true);
    } catch {
      toast({ type: "error", title: "Failed to lock app" });
    }
  }

  const NavItem = ({
    to,
    icon: Icon,
    label,
  }: {
    to: string;
    icon: React.FC<{ size?: number; className?: string }>;
    label: string;
  }) => (
    <Link
      to={to}
      className={cn(
        "flex items-center gap-3 px-3 py-2.5 rounded-md text-base transition-all",
        isActive(to)
          ? "bg-[var(--bg-active)] text-[var(--text-primary)] font-medium"
          : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      )}
    >
      <Icon size={17} />
      <span>{label}</span>
    </Link>
  );

  return (
    <aside
      className="flex flex-col shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
      style={{ width: "var(--sidebar-width)" }}
    >
      {/* Logo */}
      <div className="px-5 py-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-[var(--accent)] rounded-md flex items-center justify-center shrink-0">
            <Globe size={16} className="text-[var(--text-inverse)]" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--text-primary)] truncate leading-tight">
              SNN WP Manager
            </p>
          </div>
        </div>
      </div>

      {/* Site switcher */}
      <div className="px-3 py-2.5 border-b border-[var(--border-subtle)]">
        <button
          onClick={() => setSitesOpen(!sitesOpen)}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md hover:bg-[var(--bg-hover)] transition-colors text-left"
        >
          <div className="w-2 h-2 rounded-full bg-[var(--status-green)] shrink-0" />
          <span className="text-base text-[var(--text-primary)] flex-1 truncate">
            {activeSite?.name || activeSite?.url || "No site selected"}
          </span>
          <ChevronDown
            size={14}
            className={cn(
              "text-[var(--text-muted)] transition-transform shrink-0",
              sitesOpen && "rotate-180"
            )}
          />
        </button>
        {sitesOpen && (
          <div className="mt-1 flex flex-col gap-0.5">
            {sites.map((site) => (
              <button
                key={site.id}
                onClick={() => {
                  setActiveSite(site.id);
                  setSitesOpen(false);
                }}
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
              <Plus size={14} />
              Add site
            </Link>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 flex flex-col gap-1">
        {activeSiteId && (
          <>
            <NavItem to={`/dashboard`} icon={LayoutDashboard} label="Dashboard" />
            <NavItem to={`/posts`} icon={FileText} label="Posts" />
            <NavItem to={`/pages`} icon={FileText} label="Pages" />
            <NavItem to={`/media`} icon={Image} label="Media" />
            <NavItem to={`/comments`} icon={MessageSquare} label="Comments" />
            <NavItem to={`/users`} icon={Users} label="Users" />
            <NavItem to={`/taxonomy`} icon={Tag} label="Taxonomy" />
            <NavItem to={`/settings`} icon={Settings} label="Settings" />

            {/* WooCommerce section */}
            {caps?.hasWooCommerce && (
              <>
                <div className="mt-4 mb-1.5 px-3">
                  <span className="text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                    WooCommerce
                  </span>
                </div>
                <NavItem to={`/woocommerce/products`} icon={ShoppingBag} label="Products" />
                <NavItem to={`/woocommerce/orders`} icon={ShoppingCart} label="Orders" />
                <NavItem to={`/woocommerce/customers`} icon={UserCheck} label="Customers" />
                <NavItem to={`/woocommerce/coupons`} icon={Ticket} label="Coupons" />
                <NavItem to={`/woocommerce/reports`} icon={BarChart2} label="Reports" />
              </>
            )}
          </>
        )}

        {!activeSiteId && (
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
          className="flex items-center gap-2.5 px-3 py-2.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors flex-1 text-sm"
        >
          <Lock size={16} />
          Lock
        </button>
        <Link
          to="/settings/app"
          className="p-2.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
          title="Preferences"
        >
          <Settings size={16} />
        </Link>
      </div>
    </aside>
  );
}
