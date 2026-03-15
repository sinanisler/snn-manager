import { useAutoLock } from "./hooks/useAutoLock";
import { useEffect, lazy, Suspense } from "react";
import { MemoryRouter, Routes, Route, Navigate, useNavigate, useLocation, useParams } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { listen } from "@tauri-apps/api/event";
import { useSiteStore } from "./store/sites";
import { ToastProvider } from "./components/ui/Toast";
import { DebugConsole } from "./components/ui/DebugConsole";
import { useSessionStore } from "./store/session";
import { useUiStore } from "./store/ui";
import { SplashScreen } from "./modules/auth/SplashScreen";
import { LockScreen } from "./modules/auth/LockScreen";
import { WelcomeScreen, MasterPasswordScreen } from "./modules/onboarding/OnboardingScreens";
import { SiteUrlScreen, AppPasswordScreen, ConnectionVerifyScreen } from "./modules/onboarding/SiteConnect";
import { DashboardScreen } from "./modules/dashboard/DashboardScreen";
import { PostsScreen } from "./modules/posts/PostsScreen";
// Lazy-load PostEditor to avoid pulling in @wordpress/* packages at startup
const PostEditor = lazy(() => import("./modules/posts/PostEditor").then((m) => ({ default: m.PostEditor })));
import { MediaScreen } from "./modules/media/MediaScreen";
import { CommentsScreen } from "./modules/comments/CommentsScreen";
import { UsersScreen } from "./modules/users/UsersScreen";
import { TaxonomyScreen } from "./modules/taxonomy/TaxonomyScreen";
import { SiteSettingsScreen } from "./modules/settings/SiteSettingsScreen";
import { AppSettingsScreen } from "./modules/settings/AppSettingsScreen";
import { ProductsScreen } from "./modules/woocommerce/ProductsScreen";
import { OrdersScreen } from "./modules/woocommerce/OrdersScreen";
import { CustomersScreen } from "./modules/woocommerce/CustomersScreen";
import { CouponsScreen } from "./modules/woocommerce/CouponsScreen";
import { ReportsScreen } from "./modules/woocommerce/ReportsScreen";
import { HomeDashboard } from "./modules/home/HomeDashboard";
import { MenusScreen } from "./modules/menus/MenusScreen";
import { NavigationScreen } from "./modules/navigation/NavigationScreen";
import { TemplatesScreen } from "./modules/templates/TemplatesScreen";
import { WidgetsScreen } from "./modules/widgets/WidgetsScreen";
import { ThemesScreen } from "./modules/themes/ThemesScreen";
import { PluginsScreen } from "./modules/plugins/PluginsScreen";
import { BlockPatternsScreen } from "./modules/patterns/BlockPatternsScreen";
import { SiteHealthScreen } from "./modules/health/SiteHealthScreen";
import { AgentPanel } from "./components/ui/AgentPanel";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Don't retry on credential/auth errors — they won't self-heal
      retry: (failureCount, error) => {
        const msg = error instanceof Error ? error.message : String(error);
        if (
          msg.includes("matching entry") ||
          msg.includes("credential") ||
          msg.includes("locked") ||
          msg.includes("INVALID_CREDENTIALS")
        ) {
          return false;
        }
        return failureCount < 1;
      },
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

function AppRoutes() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setLocked } = useSessionStore();
  const { theme } = useUiStore();

  // Auto-lock idle timer
  useAutoLock();

  // Listen for lock event from Rust
  useEffect(() => {
    const unlisten = listen("app:locked", () => {
      setLocked(true);
      navigate("/lock", { replace: true });
    });
    return () => { unlisten.then((fn) => fn()); };
  }, [navigate, setLocked]);

  // Apply theme class to document
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("theme-light", "theme-dark");
    if (theme === "light") root.classList.add("theme-light");
    else if (theme === "dark") root.classList.add("theme-dark");
    else {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      if (!prefersDark) root.classList.add("theme-light");
    }
  }, [theme]);

  // Hide debug console on the app-password entry screen
  const showDebugConsole = location.pathname !== "/onboarding/app-password";

  // Never show AgentPanel on auth / lock / onboarding screens
  const isAuthRoute =
    location.pathname === "/" ||
    location.pathname === "/lock" ||
    location.pathname.startsWith("/onboarding");

  return (
    <div className="flex h-screen overflow-hidden">
      <div className="flex-1 min-w-0 overflow-hidden">
      <Routes>
      <Route path="/" element={<SplashScreen />} />
      <Route path="/home" element={<HomeDashboard />} />
      <Route path="/lock" element={<LockScreen />} />
      <Route path="/onboarding/welcome" element={<WelcomeScreen />} />
      <Route path="/onboarding/master-password" element={<MasterPasswordScreen />} />
      <Route path="/onboarding/url" element={<SiteUrlScreen />} />
      <Route path="/onboarding/app-password" element={<AppPasswordScreen />} />
      <Route path="/onboarding/verify" element={<ConnectionVerifyScreen />} />
      <Route path="/dashboard" element={<DashboardScreen />} />
      <Route path="/posts" element={<PostsScreen postType="post" />} />
      <Route path="/posts/new" element={<Suspense fallback={null}><PostEditor postType="post" /></Suspense>} />
      <Route path="/posts/:id/edit" element={<Suspense fallback={null}><PostEditor postType="post" /></Suspense>} />
      <Route path="/pages" element={<PostsScreen postType="page" />} />
      <Route path="/pages/new" element={<Suspense fallback={null}><PostEditor postType="page" /></Suspense>} />
      <Route path="/pages/:id/edit" element={<Suspense fallback={null}><PostEditor postType="page" /></Suspense>} />
      <Route path="/media" element={<MediaScreen />} />
      <Route path="/comments" element={<CommentsScreen />} />
      <Route path="/users" element={<UsersScreen />} />
      <Route path="/taxonomy/categories" element={<TaxonomyScreen type="categories" />} />
      <Route path="/taxonomy/tags" element={<TaxonomyScreen type="tags" />} />
      <Route path="/taxonomy/:taxonomySlug" element={<TaxonomyScreen type="custom" />} />
      <Route path="/settings/site" element={<SiteSettingsScreen />} />
      <Route path="/settings/app" element={<AppSettingsScreen />} />
      <Route path="/cpt/:postType" element={<CptListScreen />} />
      <Route path="/cpt/:postType/new" element={<Suspense fallback={null}><CptEditorScreen /></Suspense>} />
      <Route path="/cpt/:postType/:id/edit" element={<Suspense fallback={null}><CptEditorScreen /></Suspense>} />
      <Route path="/woocommerce/products" element={<ProductsScreen />} />
      <Route path="/woocommerce/orders" element={<OrdersScreen />} />
      <Route path="/woocommerce/customers" element={<CustomersScreen />} />
      <Route path="/woocommerce/coupons" element={<CouponsScreen />} />
      <Route path="/woocommerce/reports" element={<ReportsScreen />} />
      <Route path="/menus" element={<MenusScreen />} />
      <Route path="/navigation" element={<NavigationScreen />} />
      <Route path="/templates" element={<TemplatesScreen />} />
      <Route path="/widgets" element={<WidgetsScreen />} />
      <Route path="/themes" element={<ThemesScreen />} />
      <Route path="/plugins" element={<PluginsScreen />} />
      <Route path="/patterns" element={<BlockPatternsScreen />} />
      <Route path="/site-health" element={<SiteHealthScreen />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
      </div>
    {!isAuthRoute && <AgentPanel />}
    {showDebugConsole && <DebugConsole />}
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter initialEntries={["/"]}>
          <AppRoutes />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;

// ----- Custom Post Type wrappers (use URL param to determine which CPT) -----

function CptListScreen() {
  const { postType = "" } = useParams<{ postType: string }>();
  const capsMap = useSiteStore((s) => s.capabilities);
  const activeSiteId = useSiteStore((s) => s.activeSiteId);
  const caps = activeSiteId ? capsMap[activeSiteId] : undefined;
  const cpt = caps?.customPostTypes.find((t) => t.slug === postType);
  return <PostsScreen postType={postType} restBase={cpt?.rest_base} cptLabel={cpt?.name} />;
}

function CptEditorScreen() {
  const { postType = "" } = useParams<{ postType: string }>();
  const capsMap = useSiteStore((s) => s.capabilities);
  const activeSiteId = useSiteStore((s) => s.activeSiteId);
  const caps = activeSiteId ? capsMap[activeSiteId] : undefined;
  const cpt = caps?.customPostTypes.find((t) => t.slug === postType);
  return <PostEditor postType={postType} restBase={cpt?.rest_base} cptLabel={cpt?.name} />;
}
