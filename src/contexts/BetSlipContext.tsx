import { createContext, useContext, useState, ReactNode } from "react";

export interface BetSelection {
  id: string;
  league: string;
  team1: string;
  team2: string;
  market: string;
  odds: number;
  matchId?: number; // fixtureId for settlement tracking
}

interface BetSlipContextType {
  selections: BetSelection[];
  addSelection: (sel: BetSelection) => void;
  removeSelection: (id: string) => void;
  clearSelections: () => void;
  isSelected: (id: string) => boolean;
  toggleSelection: (sel: BetSelection) => void;
  /** Remove all selections for a specific matchId */
  removeSelectionsForMatch: (matchId: number) => void;
  /** Check if a matchId already has a selection */
  hasSelectionForMatch: (matchId: number) => boolean;
}

const BetSlipContext = createContext<BetSlipContextType | null>(null);

export const useBetSlip = () => {
  const ctx = useContext(BetSlipContext);
  if (!ctx) throw new Error("useBetSlip must be used within BetSlipProvider");
  return ctx;
};

export const BetSlipProvider = ({ children }: { children: ReactNode }) => {
  const [selections, setSelections] = useState<BetSelection[]>([]);

  const addSelection = (sel: BetSelection) =>
    setSelections((prev) => [...prev.filter((s) => s.id !== sel.id), sel]);

  const removeSelection = (id: string) =>
    setSelections((prev) => prev.filter((s) => s.id !== id));

  const clearSelections = () => setSelections([]);

  const isSelected = (id: string) => selections.some((s) => s.id === id);

  const removeSelectionsForMatch = (matchId: number) =>
    setSelections((prev) => prev.filter((s) => s.matchId !== matchId));

  const hasSelectionForMatch = (matchId: number) =>
    selections.some((s) => s.matchId === matchId);

  const toggleSelection = (sel: BetSelection) => {
    if (isSelected(sel.id)) {
      removeSelection(sel.id);
    } else {
      // Enforce single selection per match: remove any existing selection for this matchId
      if (sel.matchId) {
        setSelections((prev) => [...prev.filter((s) => s.matchId !== sel.matchId), sel]);
      } else {
        addSelection(sel);
      }
    }
  };

  return (
    <BetSlipContext.Provider value={{ selections, addSelection, removeSelection, clearSelections, isSelected, toggleSelection, removeSelectionsForMatch, hasSelectionForMatch }}>
      {children}
    </BetSlipContext.Provider>
  );
};
