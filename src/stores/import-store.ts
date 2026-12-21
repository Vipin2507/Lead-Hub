import { create } from "zustand";

type ImportState = {
  step: number;
  batchId: string | null;
  setStep: (step: number) => void;
  setBatchId: (batchId: string | null) => void;
  reset: () => void;
};

export const useImportStore = create<ImportState>((set) => ({
  step: 1,
  batchId: null,
  setStep: (step) => set({ step }),
  setBatchId: (batchId) => set({ batchId }),
  reset: () => set({ step: 1, batchId: null }),
}));
