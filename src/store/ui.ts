import { create } from "zustand";
import { persist } from "zustand/middleware";

type Theme = "dark" | "light" | "system";
type AutoLockTimeout = number; // 0 = never, otherwise minutes

interface DashboardWidgets {
  stats: boolean;
  activityChart: boolean;
  recentPosts: boolean;
  pendingComments: boolean;
}

interface UiState {
  theme: Theme;
  autoLockTimeout: AutoLockTimeout;
  sidebarCollapsed: boolean;
  onboardingComplete: boolean;
  tourComplete: boolean;
  dashboardWidgets: DashboardWidgets;
  setTheme: (theme: Theme) => void;
  setAutoLockTimeout: (timeout: AutoLockTimeout) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setOnboardingComplete: (v: boolean) => void;
  setTourComplete: (v: boolean) => void;
  setDashboardWidget: (key: keyof DashboardWidgets, visible: boolean) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: "dark",
      autoLockTimeout: 15,
      sidebarCollapsed: false,
      onboardingComplete: false,
      tourComplete: false,
      dashboardWidgets: { stats: true, activityChart: true, recentPosts: true, pendingComments: true },
      setTheme: (theme) => set({ theme }),
      setAutoLockTimeout: (autoLockTimeout) => set({ autoLockTimeout }),
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      setOnboardingComplete: (v) => set({ onboardingComplete: v }),
      setTourComplete: (v) => set({ tourComplete: v }),
      setDashboardWidget: (key, visible) =>
        set((s) => ({ dashboardWidgets: { ...s.dashboardWidgets, [key]: visible } })),
    }),
    { name: "snn-ui-store" }
  )
);
