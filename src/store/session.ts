import { create } from "zustand";

interface SessionState {
  isLocked: boolean;
  isFirstRun: boolean | null;
  isInitializing: boolean;
  /** Site ID that needs credential re-entry because its keychain entry is missing */
  reAuthSiteId: string | null;
  setLocked: (locked: boolean) => void;
  setFirstRun: (firstRun: boolean) => void;
  setInitializing: (init: boolean) => void;
  setReAuthNeeded: (siteId: string | null) => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  isLocked: true,
  isFirstRun: null,
  isInitializing: true,
  reAuthSiteId: null,
  setLocked: (locked) => set({ isLocked: locked }),
  setFirstRun: (firstRun) => set({ isFirstRun: firstRun }),
  setInitializing: (init) => set({ isInitializing: init }),
  setReAuthNeeded: (siteId) => set({ reAuthSiteId: siteId }),
}));
