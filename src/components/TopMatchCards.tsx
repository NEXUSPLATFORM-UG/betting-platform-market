import { Star } from "lucide-react";
import { useSoccerHighlights } from "@/hooks/useSoccerHighlights";
import { useBetSlip } from "@/contexts/BetSlipContext";
import { useNavigate } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";

const TopMatchCards = () => {
  const { data, isLoading } = useSoccerHighlights(36);
  const { toggleSelection, isSelected } = useBetSlip();
  const navigate = useNavigate();

  const matches = data?.[0]?.matches?.slice(0, 8) || [];

  if (isLoading) {
    return (
      <div className="overflow-hidden mb-2 md:mb-3">
        <div className="flex gap-1.5 md:gap-2">
          {[1, 2, 3, 4].map(i => (
            <Skeleton key={i} className="flex-shrink-0 min-w-[140px] md:min-w-[200px] h-[100px] md:h-[120px] rounded" />
          ))}
        </div>
      </div>
    );
  }

  if (matches.length === 0) return null;

  const handleOddClick = (match: typeof matches[0], alias: string, odds: number | string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (typeof odds !== "number") return;
    const selId = `home-${match.matchId}-${alias}`;
    toggleSelection({
      id: selId,
      league: data?.[0]?.league || "",
      team1: match.team1,
      team2: match.team2,
      market: alias,
      odds,
      matchId: match.matchId,
    });
  };

  const labels = ["1", "X", "2"];
  const doubled = [...matches, ...matches];

  return (
    <div className="overflow-hidden mb-2 md:mb-3 w-full">
      <div
        className="flex gap-2 md:gap-3 animate-marquee hover:[animation-play-state:paused]"
        style={{ width: "max-content" }}
      >
        {doubled.map((m, idx) => {
          return (
            <div
              key={`${m.matchId}-${idx}`}
              onClick={() => navigate(`/match/${m.matchId}`, {
                state: { home_team: m.team1, away_team: m.team2, tournament: data?.[0]?.league, tournament_id: data?.[0]?.tournamentId, country: "", date: m.date }
              })}
              className="flex-shrink-0 min-w-[140px] md:min-w-[200px] bg-card border border-border rounded p-1.5 md:p-2 text-[9px] md:text-[10px] cursor-pointer hover:border-bet-blue transition-colors select-none"
            >
              <div className="flex items-center justify-between mb-0.5 md:mb-1">
                <span className="text-bet-blue font-semibold truncate">{data?.[0]?.league}</span>
                <Star size={9} className="text-muted-foreground flex-shrink-0" />
              </div>
              <div className="font-medium text-foreground truncate">{m.team1}</div>
              <div className="font-medium text-foreground truncate mb-0.5 md:mb-1">{m.team2}</div>
              <div className="text-muted-foreground mb-1 md:mb-1.5">{m.time}</div>
              <div className="flex gap-1 md:gap-1.5">
                {labels.map((label, oi) => {
                  const odds = m.odds[oi];
                  const selId = `home-${m.matchId}-${label}`;
                  const selected = isSelected(selId);
                  return (
                    <button
                      key={oi}
                      onClick={(e) => handleOddClick(m, label, odds, e)}
                      className={`flex-1 rounded py-0.5 md:py-1 text-center ring-1 transition-colors border-none cursor-pointer ${
                        selected
                          ? "ring-bet-blue bg-bet-blue text-bet-blue-foreground"
                          : "ring-border bg-background hover:ring-bet-blue hover:bg-bet-blue hover:text-bet-blue-foreground"
                      }`}
                    >
                      <div className={`text-[8px] md:text-[9px] ${selected ? "text-bet-blue-foreground/80" : "text-muted-foreground"}`}>{label}</div>
                      <div className={`font-bold text-[10px] md:text-[11px] ${selected ? "text-bet-blue-foreground" : "text-bet-blue"}`}>
                        {typeof odds === "number" ? odds.toFixed(2) : "-"}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default TopMatchCards;
