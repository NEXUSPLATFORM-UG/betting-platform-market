import { useState } from "react";
import { Settings, X, Gift } from "lucide-react";
import { useVirtualBetSlip } from "@/contexts/VirtualBetSlipContext";
import { useAuth } from "@/contexts/AuthContext";
import AuthModal from "@/components/AuthModal";

const stakePresets = [500, 1000, 2000, 5000, 10000];
const MAX_PAYOUT = 1_000_000_000;
const BONUS_THRESHOLD = 3;

const VirtualBetSlip = () => {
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
        status: "pending",
        type: "virtual",
        totalOdds,
        stake,
        potentialWin,
        matches: selections.map(s => ({
          team1: s.team1,
          team2: s.team2,
          selection: s.market,
          odds: s.odds,
          status: "pending",
          matchId: s.matchId,
        })),
      });
      clearSelections();
      const { toast } = await import("sonner");
      toast.success("Virtual bet placed successfully!");
    } catch (e: any) {
      const { toast } = await import("sonner");
      toast.error(e.message || "Failed to place bet");
    } finally {
      setPlacing(false);
    }
  };

  return (
    <>
      <aside className="bg-card border-l border-border sticky top-[100px] h-[calc(100vh-100px)] overflow-y-auto text-sm flex flex-col">
        <div className="flex bg-border h-[40px] flex-shrink-0">
          <div className="flex-1 flex items-center justify-center text-xs font-bold cursor-pointer bg-card border-t-2 border-bet-blue text-foreground">
            Virtual Slip {selections.length > 0 && (
              <span className="ml-1 bg-bet-blue text-bet-blue-foreground rounded-full w-4 h-4 flex items-center justify-center text-[10px]">
                {selections.length}
              </span>
            )}
          </div>
          <div className="flex-1 flex items-center justify-center text-xs font-bold cursor-pointer text-muted-foreground bg-muted">
            My bets
          </div>
        </div>

        <div className="px-3 py-2 flex items-center justify-between text-xs font-bold flex-shrink-0">
          <span>VIRTUAL BETS</span>
          <div className="flex items-center gap-2">
            {selections.length > 0 && (
              <button onClick={clearSelections} className="text-[10px] text-destructive hover:underline cursor-pointer">
                Clear all
              </button>
            )}
            <Settings size={14} className="text-muted-foreground" />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3">
          {selections.length === 0 ? (
            <p className="text-[11px] text-muted-foreground text-center py-8">
              Add virtual events to the bet slip
            </p>
          ) : (
            <div className="space-y-2">
              {selections.map((sel) => (
                <div key={sel.id} className="bg-background rounded border border-border p-2 relative">
                  <button
                    onClick={() => removeSelection(sel.id)}
                    className="absolute top-1.5 right-1.5 text-muted-foreground hover:text-destructive cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                  <div className="text-[10px] text-muted-foreground mb-0.5">{sel.league}</div>
                  <div className="text-[11px] font-medium text-foreground">
                    {sel.team1} vs {sel.team2}
                  </div>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-[10px] font-semibold text-muted-foreground">{sel.market}</span>
                    <span className="text-xs font-bold text-bet-blue">{sel.odds.toFixed(2)}</span>
                  </div>
                </div>
              ))}

              <div className="flex items-center justify-between py-1 text-xs font-bold">
                <span>Total odds</span>
                <span className="text-bet-blue">{totalOdds.toFixed(2)}</span>
              </div>

              {hasBonus && (
                <div className="flex items-center gap-1.5 bg-accent/10 border border-accent/30 rounded px-2 py-1.5">
                  <Gift size={11} className="text-accent flex-shrink-0" />
                  <span className="text-[10px] font-bold text-accent">
                    {selections.length}-game bonus +{Math.round(bonusRate * 100)}% applied!
                  </span>
                </div>
              )}

              {payoutExceeded && (
                <div className="bg-destructive/10 border border-destructive/40 rounded px-2 py-1.5 text-[10px] text-destructive font-bold">
                  Max payout is {currency} 1,000,000,000. Reduce your stake or remove a game.
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-3 py-3 flex-shrink-0 border-t border-border space-y-2">
          <div>
            <label className="text-[10px] text-muted-foreground font-semibold mb-1 block">STAKE ({currency})</label>
            <input
              type="number"
              value={stake}
              onChange={(e) => setStake(Number(e.target.value))}
              className="w-full h-[36px] border border-border rounded px-3 text-sm font-bold bg-background text-foreground focus:outline-none focus:border-bet-blue"
            />
          </div>

          <div className="flex gap-1 flex-wrap">
            {stakePresets.map((amt) => (
              <button
                key={amt}
                onClick={() => setStake(amt)}
                className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer transition-colors ${
                  stake === amt
                    ? "bg-bet-blue text-bet-blue-foreground border-bet-blue"
                    : "bg-background border-border text-foreground hover:border-bet-blue"
                }`}
              >
                {amt.toLocaleString()}
              </button>
            ))}
          </div>

          {selections.length > 0 && (
            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Potential win</span>
                <span className={`font-bold ${payoutExceeded ? "text-destructive" : "text-success"}`}>
                  {potentialWin.toLocaleString()} {currency}
                </span>
              </div>
              {hasBonus && (
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-accent">Bonus (+{Math.round(bonusRate * 100)}%)</span>
                  <span className="text-accent font-bold">
                    +{Math.floor(stake * totalOdds * bonusRate).toLocaleString()} {currency}
                  </span>
                </div>
              )}
            </div>
          )}

          <button
            onClick={handlePlaceBet}
            className={`w-full h-[40px] font-bold text-sm rounded transition-colors ${
              selections.length > 0 && !payoutExceeded
                ? "bg-success hover:bg-success/90 text-success-foreground cursor-pointer"
                : "bg-muted text-muted-foreground cursor-not-allowed"
            }`}
            disabled={selections.length === 0 || placing || payoutExceeded}
          >
            {placing ? "PLACING..." : payoutExceeded ? "MAX PAYOUT REACHED" : "PLACE BET"}
          </button>
        </div>
      </aside>
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} defaultTab="login" />
    </>
  );
};

export default VirtualBetSlip;
