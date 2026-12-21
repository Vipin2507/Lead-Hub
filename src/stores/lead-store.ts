"use client";

import { create } from "zustand";

type LeadUiState = {
  selectedIds: string[];
  drawerId: string | null;
  toggleSelected: (id: string) => void;
  setSelected: (ids: string[]) => void;
  clearSelected: () => void;
  setDrawerId: (id: string | null) => void;
};

export const useLeadStore = create<LeadUiState>((set) => ({
  selectedIds: [],
  drawerId: null,
  toggleSelected: (id) =>
    set((state) => ({
      selectedIds: state.selectedIds.includes(id)
        ? state.selectedIds.filter((item) => item !== id)
        : [...state.selectedIds, id],
    })),
  setSelected: (selectedIds) => set({ selectedIds }),
  clearSelected: () => set({ selectedIds: [] }),
  setDrawerId: (drawerId) => set({ drawerId }),
}));
