import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { X, Gift } from "lucide-react";
import { useVirtualBetSlip } from "@/contexts/VirtualBetSlipContext";
import { useAuth } from "@/contexts/AuthContext";
import { useState } from "react";
import AuthModal from "@/components/AuthModal";

const stakePresets = [500, 1000, 2000, 5000, 10000];
const MAX_PAYOUT = 1_000_000_000;
const BONUS_THRESHOLD = 3;

interface VirtualMobileBetSlipDrawerProps {
  open: boolean;
  onClose: () => void;
}

const VirtualMobileBetSlipDrawer = ({ open, onClose }: VirtualMobileBetSlipDrawerProps) => {
  const { selections, removeSelection, clearSelections } = useVirtualBetSlip();
  const { isLoggedIn, placeBet, currency } = useAuth();
  const [stake, setStake] = useState(1000);
  const [authOpen, setAuthOpen] = useState(false);
  const [placing, setPlacing] = useState(false);

  const totalOdds = selections.reduce((acc, s) => acc * s.odds, 1);
  const hasBonus = selections.length >= BONUS_THRESHOLD;
  const bonusRate = hasBonus ? (selections.length - 2) * 0.02 : 0;
  const potentialWin = Math.floor(stake * totalOdds * (1 + bonusRate));
  const payoutExceeded = potentialWin > MAX_PAYOUT;

  const handlePlaceBet = async () => {
    if (!isLoggedIn) {
      setAuthOpen(true);
      return;
    }
    if (payoutExceeded) return;
    setPlacing(true);
    try {
      await placeBet({
        status: "pending", type: "virtual", totalOdds, stake, potentialWin,
        matches: selections.map(s => ({ team1: s.team1, team2: s.team2, selection: s.market, odds: s.odds, status: "pending", matchId: s.matchId })),
      });
      clearSelections();
      const { toast } = await import("sonner");
      toast.success("Virtual bet placed successfully!");
      onClose();
    } catch (e: any) {
      const { toast } = await import("sonner");
      toast.error(e.message || "Failed to place bet");
    } finally {
      setPlacing(false);
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
        <SheetContent side="bottom" className="rounded-t-2xl p-0 flex flex-col z-[1500]" style={{ bottom: "56px", height: "65vh", maxHeight: "65vh" }}>
          <div className="px-3 py-2 border-b border-border flex-shrink-0 flex items-center justify-between">
            <SheetTitle className="text-xs font-bold">
              Virtual Slip {selections.length > 0 && <span className="ml-1 bg-bet-blue text-bet-blue-foreground rounded-full px-1.5 py-0.5 text-[9px]">{selections.length}</span>}
            </SheetTitle>
            {selections.length > 0 && (
              <button onClick={clearSelections} className="text-[9px] text-destructive hover:underline">Clear all</button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-1.5 min-h-0">
            {selections.length === 0 ? (
              <p className="text-[10px] text-muted-foreground text-center py-6">Add virtual events to the bet slip</p>
            ) : (
              <div className="space-y-1.5">
                {selections.map((sel) => (
                  <div key={sel.id} className="bg-background rounded border border-border p-1.5 relative">
                    <button onClick={() => removeSelection(sel.id)} className="absolute top-1 right-1 text-muted-foreground hover:text-destructive"><X size={10} /></button>
                    <div className="text-[9px] text-muted-foreground">{sel.league}</div>
                    <div className="text-[10px] font-medium text-foreground">{sel.team1} vs {sel.team2}</div>
                    <div className="flex items-center justify-between mt-0.5">
                      <span className="text-[9px] font-semibold text-muted-foreground">{sel.market}</span>
                      <span className="text-[10px] font-bold text-bet-blue">{sel.odds.toFixed(2)}</span>
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between py-0.5 text-[10px] font-bold">
                  <span>Total odds</span>
                  <span className="text-bet-blue">{totalOdds.toFixed(2)}</span>
                </div>
                {hasBonus && (
                  <div className="flex items-center gap-1 bg-accent/10 border border-accent/30 rounded px-2 py-1">
                    <Gift size={9} className="text-accent flex-shrink-0" />
                    <span className="text-[9px] font-bold text-accent">{selections.length}-game bonus +{Math.round(bonusRate * 100)}% applied!</span>
                  </div>
                )}
                {payoutExceeded && (
                  <div className="bg-destructive/10 border border-destructive/40 rounded px-2 py-1 text-[9px] text-destructive font-bold">
                    Max payout is {currency} 1,000,000,000. Reduce stake or remove a game.
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="px-3 py-2 flex-shrink-0 border-t border-border space-y-1">
            <div className="flex items-center gap-1.5">
              <input type="number" value={stake} onChange={(e) => setStake(Number(e.target.value))}
                className="flex-1 h-[28px] border border-border rounded px-2 text-[11px] font-bold bg-background text-foreground focus:outline-none focus:border-bet-blue" />
              {stakePresets.slice(0, 4).map((amt) => (
                <button key={amt} onClick={() => setStake(amt)}
                  className={`px-1 py-0.5 rounded text-[8px] font-bold border cursor-pointer transition-colors ${
                    stake === amt ? "bg-bet-blue text-bet-blue-foreground border-bet-blue" : "bg-background border-border text-foreground hover:border-bet-blue"
                  }`}>{amt >= 1000 ? `${amt/1000}k` : amt}</button>
              ))}
            </div>
            {selections.length > 0 && (
              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-muted-foreground">Potential win</span>
                  <span className={`font-bold ${payoutExceeded ? "text-destructive" : "text-[hsl(var(--success))]"}`}>
                    {potentialWin.toLocaleString()} {currency}
                  </span>
                </div>
                {hasBonus && (
                  <div className="flex items-center justify-between text-[9px]">
                    <span className="text-accent">Bonus +{Math.round(bonusRate * 100)}%</span>
                    <span className="text-accent font-bold">+{Math.floor(stake * totalOdds * bonusRate).toLocaleString()} {currency}</span>
                  </div>
                )}
              </div>
            )}
            <button onClick={handlePlaceBet}
              className={`w-full h-[34px] font-bold text-xs rounded transition-colors ${
                selections.length > 0 && !payoutExceeded
                  ? "bg-[hsl(var(--success))] hover:bg-[hsl(var(--success))]/90 text-[hsl(var(--success-foreground))] cursor-pointer"
                  : "bg-muted text-muted-foreground cursor-not-allowed"
              }`}
              disabled={selections.length === 0 || placing || payoutExceeded}>
              {placing ? "PLACING..." : payoutExceeded ? "MAX PAYOUT REACHED" : "PLACE BET"}
            </button>
          </div>
        </SheetContent>
      </Sheet>
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} defaultTab="login" />
    </>
  );
};

export default VirtualMobileBetSlipDrawer;
