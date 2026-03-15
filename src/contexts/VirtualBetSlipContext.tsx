import { createContext, useContext, useState, ReactNode } from "react";

export interface VirtualBetSelection {
  id: string;
  league: string;
  team1: string;
  team2: string;
  market: string;
  odds: number;
  matchId?: number;
}

interface VirtualBetSlipContextType {
  selections: VirtualBetSelection[];
  addSelection: (sel: VirtualBetSelection) => void;
  removeSelection: (id: string) => void;
  clearSelections: () => void;
  isSelected: (id: string) => boolean;
  toggleSelection: (sel: VirtualBetSelection) => void;
  removeSelectionsForMatch: (matchId: number) => void;
  hasSelectionForMatch: (matchId: number) => boolean;
}

const VirtualBetSlipContext = createContext<VirtualBetSlipContextType | null>(null);

export const useVirtualBetSlip = () => {
  const ctx = useContext(VirtualBetSlipContext);
  if (!ctx) throw new Error("useVirtualBetSlip must be used within VirtualBetSlipProvider");
  return ctx;
};

export const VirtualBetSlipProvider = ({ children }: { children: ReactNode }) => {
  const [selections, setSelections] = useState<VirtualBetSelection[]>([]);

  const addSelection = (sel: VirtualBetSelection) =>
    setSelections((prev) => [...prev.filter((s) => s.id !== sel.id), sel]);

  const removeSelection = (id: string) =>
    setSelections((prev) => prev.filter((s) => s.id !== id));

  const clearSelections = () => setSelections([]);

  const isSelected = (id: string) => selections.some((s) => s.id === id);

  const removeSelectionsForMatch = (matchId: number) =>
    setSelections((prev) => prev.filter((s) => s.matchId !== matchId));

  const hasSelectionForMatch = (matchId: number) =>
    selections.some((s) => s.matchId === matchId);

  const toggleSelection = (sel: VirtualBetSelection) => {
    if (isSelected(sel.id)) {
      removeSelection(sel.id);
    } else {
      if (sel.matchId) {
        setSelections((prev) => [...prev.filter((s) => s.matchId !== sel.matchId), sel]);
      } else {
        addSelection(sel);
      }
    }
  };

  return (
    <VirtualBetSlipContext.Provider value={{ selections, addSelection, removeSelection, clearSelections, isSelected, toggleSelection, removeSelectionsForMatch, hasSelectionForMatch }}>
      {children}
    </VirtualBetSlipContext.Provider>
  );
};
