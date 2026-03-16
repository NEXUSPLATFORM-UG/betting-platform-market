import { useQuery } from "@tanstack/react-query";
import { UNSUPPORTED_MARKET_PATTERNS } from "@/lib/betSettlement";

interface Outcome {
  alias: string;
  outcome_name: string;
  outcome_id: string;
  odds: number;
  active: number;
}

export interface Market {
  market_id: number;
  market_name: string;
  specifier: string;
  status: number;
  status_name: string;
  outcomes: Outcome[];
  handicap: boolean;
}

export interface MatchDetail {
  match_id: number;
  home_team: string;
  away_team: string;
  tournament: string;
  tournament_id: number;
  country: string;
  date: string;
  status: number;
  fixture_status: {
    status_name: string;
    home_score: string;
    away_score: string;
    match_status: string;
    event_time: string;
    markets: number;
  };
  markets: Market[];
}

/** Metadata passed via route state since the match detail API doesn't include it */
export interface MatchMeta {
  home_team: string;
  away_team: string;
  tournament: string;
  tournament_id: number;
  country: string;
  date: string;
  fixture_status?: {
    status_name: string;
    home_score: string;
    away_score: string;
    match_status: string;
    event_time: string;
    markets: number;
  };
}

interface ApiMatchResponse {
  producer_id: number;
  producer_status: number;
  markets: Market[];
}

export function useMatchDetail(matchId: number | undefined, meta?: MatchMeta) {
  return useQuery<MatchDetail>({
    queryKey: ["match-detail", matchId],
    queryFn: async () => {
      const res = await fetch(`https://fx.banda.software/ug/v2/match/${matchId}`);
      if (!res.ok) throw new Error("Failed to fetch match details");
      const json: ApiMatchResponse = await res.json();

      // Filter only active & open markets, active outcomes, and exclude
      // markets the settlement resolver cannot correctly decide (scorer, HT/FT, etc.)
      const markets = (json.markets || [])
        .filter(m => {
          if (m.status !== 0) return false;
          const nameLower = m.market_name.toLowerCase();
          return !UNSUPPORTED_MARKET_PATTERNS.some(p => nameLower.includes(p));
        })
        .map(m => ({
          ...m,
          outcomes: m.outcomes.filter(o => o.active === 1),
        }))
        .filter(m => m.outcomes.length > 0);

      return {
        match_id: matchId!,
        home_team: meta?.home_team || "Home",
        away_team: meta?.away_team || "Away",
        tournament: meta?.tournament || "",
        tournament_id: meta?.tournament_id || 0,
        country: meta?.country || "",
        date: meta?.date || "",
        status: 0,
        fixture_status: meta?.fixture_status || {
          status_name: "",
          home_score: "",
          away_score: "",
          match_status: "",
          event_time: "",
          markets: markets.length,
        },
        markets,
      };
    },
    enabled: !!matchId,
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
}
