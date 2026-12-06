import { create } from "zustand";

type AgentState = {
  isActive: boolean;
  abortController: AbortController | null;

  setActive: (active: boolean) => void;
  createAbortController: () => AbortController;
  abort: () => void;
  reset: () => void;
};

export const useAgentStore = create<AgentState>((set, get) => ({
  isActive: false,
  abortController: null,

  setActive: (active) => {
    set({ isActive: active });
    if (!active) {
      get().abort();
    }
  },

  createAbortController: () => {
    const controller = new AbortController();
    set({ abortController: controller });
    return controller;
  },

  abort: () => {
    const { abortController } = get();
    if (abortController) {
      abortController.abort();
      set({ abortController: null, isActive: false });
    }
  },

  reset: () =>
    set({
      isActive: false,
      abortController: null,
    }),
}));
