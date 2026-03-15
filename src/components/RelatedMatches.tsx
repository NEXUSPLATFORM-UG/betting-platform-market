import { useNavigate } from "react-router-dom";
import { useBetSlip } from "@/contexts/BetSlipContext";
import { useQuery } from "@tanstack/react-query";

interface ApiMatch {
  match_id: number;
  tournament: string;
  tournament_id: number;
  country: string;
  home_team: string;
  away_team: string;
  date: string;
  highlight_market: {
    outcomes: { alias: string; odds: number; active: number }[];
  };
  fixture_status: {
    status_name: string;
    home_score: string;
    away_score: string;
    match_status: string;
    event_time: string;
    markets: number;
  };
}

function useRelatedMatches(tournamentId: number, excludeMatchId: number) {
  return useQuery({
    queryKey: ["related-matches", tournamentId],
    queryFn: async () => {
      const res = await fetch(
        `https://fx.banda.software/ug/v2/highlights/1?page=1&per_page=20&boosted=0&highlight_market_id=0&tournament_id=${tournamentId}&category_id=0&upcoming=0&today=0&match_live_status=0`
      );
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      return (json.data as ApiMatch[]).filter(m => m.match_id !== excludeMatchId);
    },
    enabled: tournamentId > 0,
    staleTime: 60_000,
  });
}

export default function RelatedMatches({ tournamentId, currentMatchId, tournament, country }: {
  tournamentId: number;
  currentMatchId: number;
  tournament: string;
  country: string;
}) {
  const { data: matches, isLoading } = useRelatedMatches(tournamentId, currentMatchId);
  const { toggleSelection, isSelected } = useBetSlip();
  const navigate = useNavigate();

  if (isLoading || !matches || matches.length === 0) return null;

  const headers = ["1", "X", "2"];

  return (
    <div className="mt-6">
      <h3 className="text-sm font-bold text-foreground mb-2">
        Other matches — {country}. {tournament}
      </h3>
      <div className="bg-card border border-border rounded-lg overflow-hidden">
        {matches.map((match, i) => {
          const outcomes = match.highlight_market?.outcomes || [];
          const get1 = outcomes.find(o => o.alias === "1");
          const getX = outcomes.find(o => o.alias === "X");
          const get2 = outcomes.find(o => o.alias === "2");
          const odds = [get1?.odds, getX?.odds, get2?.odds];

          return (
            <div
              key={match.match_id}
              className={`flex items-center py-2 px-3 hover:bg-muted/50 transition-colors cursor-pointer ${i > 0 ? "border-t border-border" : ""}`}
              onClick={() =>
                navigate(`/match/${match.match_id}`, {
                  state: {
                    home_team: match.home_team,
                    away_team: match.away_team,
                    tournament: match.tournament,
                    tournament_id: match.tournament_id,
                    country: match.country,
                    date: match.date,
                    fixture_status: match.fixture_status,
                  },
                })
              }
            >
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium text-foreground truncate">{match.home_team}</div>
                <div className="text-xs font-medium text-foreground truncate">{match.away_team}</div>
                <div className="text-[10px] text-muted-foreground">
                  {new Date(match.date).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                </div>
              </div>
              <div className="flex gap-1">
                {odds.map((odd, oi) => {
                  if (!odd) return null;
                  const selId = `related-${match.match_id}-${headers[oi]}`;
                  const selected = isSelected(selId);
                  return (
                    <button
                      key={oi}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelection({
                          id: selId,
                          league: `${match.country}. ${match.tournament}`,
                          team1: match.home_team,
                          team2: match.away_team,
                          market: headers[oi],
                          odds: odd,
                        });
                      }}
                      className={`w-[52px] h-[36px] flex flex-col items-center justify-center rounded border text-xs transition-colors ${
                        selected
                          ? "bg-bet-blue text-bet-blue-foreground border-bet-blue"
                          : "bg-background border-border hover:border-bet-blue"
                      }`}
                    >
                      <span className={`text-[9px] font-semibold ${selected ? "text-bet-blue-foreground/70" : "text-muted-foreground"}`}>{headers[oi]}</span>
                      <span className={`font-bold ${selected ? "text-bet-blue-foreground" : "text-bet-blue"}`}>{odd.toFixed(2)}</span>
                    </button>
                  );
                })}
              </div>
              <div className="w-[40px] text-center">
                <span className="text-[10px] text-bet-blue font-bold">+{match.fixture_status?.markets || 0}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
