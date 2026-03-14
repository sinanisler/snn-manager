import { create } from "zustand";

interface SessionState {
  isLocked: boolean;
  isFirstRun: boolean | null;
  isInitializing: boolean;
  setLocked: (locked: boolean) => void;
  setFirstRun: (firstRun: boolean) => void;
  setInitializing: (init: boolean) => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  isLocked: true,
  isFirstRun: null,
  isInitializing: true,
  setLocked: (locked) => set({ isLocked: locked }),
  setFirstRun: (firstRun) => set({ isFirstRun: firstRun }),
  setInitializing: (init) => set({ isInitializing: init }),
}));
