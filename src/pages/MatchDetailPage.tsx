import { useParams, useNavigate, useLocation } from "react-router-dom";
import { useMatchDetail, Market, MatchMeta } from "@/hooks/useMatchDetail";
import { useBetSlip } from "@/contexts/BetSlipContext";
import { useLiveMatchTracker } from "@/hooks/useLiveMatchTracker";
import SiteHeader from "@/components/SiteHeader";
import BetSlip from "@/components/BetSlip";
import LeftSidebar from "@/components/LeftSidebar";
import BottomNav from "@/components/BottomNav";
import MobileBetSlipDrawer from "@/components/MobileBetSlipDrawer";
import MobileSportsDrawer from "@/components/MobileSportsDrawer";
import RelatedMatches from "@/components/RelatedMatches";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, ChevronDown, ChevronUp, Search } from "lucide-react";
import { useState, useMemo } from "react";
import { useIsMobile } from "@/hooks/use-mobile";

function GameTrackerWidget({ matchId }: { matchId: number }) {
  return (
    <div className="mb-2 rounded-lg overflow-hidden border border-border bg-card">
      <iframe
        src={`https://gsm-widgets.betstream.betgenius.com/multisportgametracker?productName=touchvas&fixtureId=${matchId}`}
        className="w-full border-0"
        style={{ height: "320px" }}
        title="Match Tracker"
        allowFullScreen
      />
    </div>
  );
}

/** Phase label shown below the tracker widget */
function LiveStatusBar({ phase, minute, homeScore, awayScore, htH, htA, available }:
  { phase: string; minute: string; homeScore: number; awayScore: number; htH: number | null; htA: number | null; available: boolean }) {
  if (!available || !phase || phase === "PreMatch") return null;

  const phaseLabel: Record<string, string> = {
    FirstHalf: "1st Half", HalfTime: "Half Time", SecondHalf: "2nd Half",
    ExtraTimeFirstHalf: "ET 1st Half", ExtraTimeHalfTime: "ET Half Time",
    ExtraTimeSecondHalf: "ET 2nd Half", Penalties: "Penalties",
    FullTime: "Full Time", PostMatch: "Full Time",
  };
  const label = phaseLabel[phase] || phase;
  const isLive = phase !== "FullTime" && phase !== "PostMatch";

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 text-xs px-1">
      <span className={`inline-flex items-center gap-1 font-bold px-2 py-0.5 rounded-full text-[10px] ${
        isLive ? "bg-green-500/15 text-green-500 border border-green-500/30" : "bg-muted text-muted-foreground"
      }`}>
        {isLive && <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />}
        {label}{minute ? ` ${minute.trim()}` : ""}
      </span>
      <span className="font-mono font-black text-sm text-foreground">{homeScore} – {awayScore}</span>
      {htH !== null && htA !== null && (phase === "SecondHalf" || phase === "FullTime" || phase === "PostMatch") && (
        <span className="text-muted-foreground">(HT {htH}–{htA})</span>
      )}
    </div>
  );
}

function MarketSection({ market, matchId, homeTeam, awayTeam }: { market: Market; matchId: number; homeTeam: string; awayTeam: string }) {
  const [open, setOpen] = useState(true);
  const { toggleSelection, isSelected } = useBetSlip();

  const handleSelect = (outcome: typeof market.outcomes[0]) => {
    const selId = `${matchId}-${market.market_id}-${outcome.outcome_id}`;
    toggleSelection({
      id: selId, league: "", team1: homeTeam, team2: awayTeam,
      market: `${market.market_name} - ${outcome.outcome_name}`, odds: outcome.odds,
      matchId,
    });
  };

  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-3 py-2 bg-secondary text-secondary-foreground text-xs md:text-sm font-bold hover:bg-secondary/90 transition-colors"
      >
        <span className="flex items-center gap-1.5">
          <span className="text-accent">⚡</span>
          <span className="truncate">{market.market_name}</span>
          {market.specifier && <span className="text-[10px] md:text-xs font-normal text-secondary-foreground/70">({market.specifier})</span>}
          <span className="text-[10px] md:text-xs font-normal text-muted-foreground">({market.outcomes.length})</span>
        </span>
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>
      {open && (
        <div className="p-1.5 md:p-2">
          <div className={`grid gap-1 md:gap-1.5 ${market.outcomes.length <= 3 ? "grid-cols-3" : market.outcomes.length <= 6 ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-3"}`}>
            {market.outcomes.map((outcome) => {
              const selId = `${matchId}-${market.market_id}-${outcome.outcome_id}`;
              const selected = isSelected(selId);
              return (
                <button
                  key={outcome.outcome_id}
                  onClick={() => handleSelect(outcome)}
                  className={`flex items-center justify-between px-2 py-1.5 md:px-3 md:py-2 rounded text-xs md:text-sm transition-colors ${
                    selected ? "bg-bet-blue text-bet-blue-foreground" : "bg-background hover:bg-muted border border-border"
                  }`}
                >
                  <span className={`text-[10px] md:text-xs truncate mr-1 ${selected ? "text-bet-blue-foreground/80" : "text-muted-foreground"}`}>
                    {outcome.outcome_name}
                  </span>
                  <span className={`font-bold text-xs md:text-sm ${selected ? "text-bet-blue-foreground" : "text-bet-blue"}`}>
                    {outcome.odds.toFixed(outcome.odds >= 100 ? 0 : outcome.odds >= 10 ? 1 : 2)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

const MatchDetailPage = () => {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const meta = location.state as (MatchMeta & { sport_id?: number }) | undefined;
  const isMobile = useIsMobile();

  const numericMatchId = matchId ? Number(matchId) : undefined;
  const { data: match, isLoading, error } = useMatchDetail(numericMatchId, meta);

  // Live 2-second tracker poll from BetGenius
  const tracker = useLiveMatchTracker(numericMatchId, meta?.sport_id ?? 1);

  const [searchTerm, setSearchTerm] = useState("");
  const [betSlipOpen, setBetSlipOpen] = useState(false);
  const [sportsOpen, setSportsOpen] = useState(false);
  const [activeSport, setActiveSport] = useState(
    meta?.sport_id === 2 ? "Basketball" : meta?.sport_id === 5 ? "Tennis" : meta?.sport_id === 21 ? "Cricket" : "Soccer"
  );

  const filteredMarkets = useMemo(() => {
    if (!match) return [];
    if (!searchTerm) return match.markets;
    const term = searchTerm.toLowerCase();
    return match.markets.filter(m => m.market_name.toLowerCase().includes(term));
  }, [match, searchTerm]);

  return (
    <>
      <SiteHeader />
      <div className={`min-h-screen pt-[72px] ${isMobile ? "pb-16" : "grid grid-cols-[200px_1fr_300px]"}`}>
        {!isMobile && (
          <LeftSidebar activeSport={activeSport} onSportChange={(s) => { setActiveSport(s); navigate("/"); }} />
        )}

        <main className="p-3 overflow-x-hidden">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to matches
          </button>

          {isLoading && (
            <div className="space-y-3">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-12 w-full" />
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-32 w-full" />
              ))}
            </div>
          )}

          {error && (
            <div className="text-destructive text-center py-10">Failed to load match details.</div>
          )}

          {match && (
            <>
              <GameTrackerWidget matchId={match.match_id} />

              <LiveStatusBar
                phase={tracker.currentPhase}
                minute={tracker.minute}
                homeScore={tracker.available ? tracker.homeScore : parseInt(match.fixture_status?.home_score || "0") || 0}
                awayScore={tracker.available ? tracker.awayScore : parseInt(match.fixture_status?.away_score || "0") || 0}
                htH={tracker.htHomeScore}
                htA={tracker.htAwayScore}
                available={tracker.available || !!match.fixture_status?.match_status}
              />

              <div className="flex items-center gap-3 mb-3">
                <span className="text-xs font-bold text-foreground whitespace-nowrap">
                  All markets ({filteredMarkets.length})
                </span>
                <div className="relative flex-1 max-w-xs">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Search markets..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-7 pr-3 py-1.5 text-xs rounded border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {filteredMarkets.map((market, idx) => (
                  <MarketSection
                    key={`${market.market_id}-${market.specifier}-${idx}`}
                    market={market}
                    matchId={match.match_id}
                    homeTeam={match.home_team}
                    awayTeam={match.away_team}
                  />
                ))}
              </div>

              {filteredMarkets.length === 0 && searchTerm && (
                <div className="text-center text-muted-foreground text-sm py-8">
                  No markets matching "{searchTerm}"
                </div>
              )}

              {match.tournament_id > 0 && (
                <RelatedMatches
                  tournamentId={match.tournament_id}
                  currentMatchId={match.match_id}
                  tournament={match.tournament}
                  country={match.country}
                />
              )}
            </>
          )}
        </main>

        {!isMobile && <BetSlip />}
      </div>

      {isMobile && (
        <>
          <BottomNav onOpenBetSlip={() => setBetSlipOpen(true)} onOpenSports={() => setSportsOpen(true)} />
          <MobileBetSlipDrawer open={betSlipOpen} onClose={() => setBetSlipOpen(false)} />
          <MobileSportsDrawer open={sportsOpen} onClose={() => setSportsOpen(false)} activeSport={activeSport} onSportChange={(s) => { setActiveSport(s); navigate("/"); }} />
        </>
      )}
    </>
  );
};

export default MatchDetailPage;
