import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { WPSite, SiteCapabilities } from "../types/wordpress";

interface SitesState {
  sites: WPSite[];
  activeSiteId: string | null;
  setSites: (sites: WPSite[]) => void;
  addSite: (site: WPSite) => void;
  removeSite: (id: string) => void;
  updateSite: (id: string, updates: Partial<WPSite>) => void;
  setActiveSite: (id: string) => void;
  getActiveSite: () => WPSite | undefined;
  capabilities: Record<string, SiteCapabilities>;
  setCapabilities: (siteId: string, caps: SiteCapabilities) => void;
  clearSites: () => void;
}

export const useSiteStore = create<SitesState>()(
  persist(
    (set, get) => ({
      sites: [],
      activeSiteId: null,
      capabilities: {},

      setSites: (sites) => set({ sites }),

      addSite: (site) =>
        set((state) => ({ sites: [...state.sites, site] })),

      removeSite: (id) =>
        set((state) => {
          const remaining = state.sites.filter((s) => s.id !== id);
          const newCaps = { ...state.capabilities };
          delete newCaps[id];
          return {
            sites: remaining,
            activeSiteId: state.activeSiteId === id
              ? remaining[0]?.id ?? null
              : state.activeSiteId,
            capabilities: newCaps,
          };
        }),

      updateSite: (id, updates) =>
        set((state) => ({
          sites: state.sites.map((s) => (s.id === id ? { ...s, ...updates } : s)),
        })),

      setActiveSite: (id) => set({ activeSiteId: id }),

      getActiveSite: () => {
        const state = get();
        return state.sites.find((s) => s.id === state.activeSiteId);
      },

      setCapabilities: (siteId, caps) =>
        set((state) => ({
          capabilities: { ...state.capabilities, [siteId]: caps },
        })),

      clearSites: () => set({ sites: [], activeSiteId: null, capabilities: {} }),
    }),
    {
      name: "snn-sites-store",
      partialize: (state) => ({
        sites: state.sites,
        activeSiteId: state.activeSiteId,
      }),
    }
  )
);
