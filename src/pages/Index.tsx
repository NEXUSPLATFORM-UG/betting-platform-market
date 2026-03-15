import { useState, useEffect, useRef, useCallback } from "react";
import SiteHeader from "@/components/SiteHeader";
import LeftSidebar from "@/components/LeftSidebar";
import BetSlip from "@/components/BetSlip";
import TopMatchCards from "@/components/TopMatchCards";
import MatchTable from "@/components/MatchTable";
import HeroSlide from "@/components/HeroSlide";
import LeagueFilterBar, { type MatchFilter } from "@/components/LeagueFilterBar";
import BottomNav from "@/components/BottomNav";
import MobileBetSlipDrawer from "@/components/MobileBetSlipDrawer";
import MobileSportsDrawer from "@/components/MobileSportsDrawer";
import { useSoccerHighlights } from "@/hooks/useSoccerHighlights";
import { useSportHighlights, twoWayOdds, threeWayOdds } from "@/hooks/useSportHighlights";
import { Skeleton } from "@/components/ui/skeleton";
import { Loader2 } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";

const matchHeaders = ["1", "X", "2", "1X", "12", "X2", "G-G YES", "G-G NO"];
const basketballHeaders = ["1", "", "2", "", "", "", "", ""];
const cricketHeaders = ["1", "X", "2", "", "", "", "", ""];
const tennisHeaders = ["1", "", "2", "", "", "", "", ""];

const sportHeaders: Record<string, string[]> = {
  Soccer: matchHeaders,
  Basketball: basketballHeaders,
  Cricket: cricketHeaders,
  Tennis: tennisHeaders,
};

const Index = () => {
  const isMobile = useIsMobile();
  const [activeSport, setActiveSport] = useState("Soccer");
  const [activeLeague, setActiveLeague] = useState<string | null>(null);
  const [activeLeagueTournamentId, setActiveLeagueTournamentId] = useState<number | undefined>(undefined);
  const [betSlipOpen, setBetSlipOpen] = useState(false);
  const [sportsOpen, setSportsOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<MatchFilter>("all");

  const handleFilterChange = (f: MatchFilter) => {
    setActiveFilter(f);
    setActiveLeague(null);
    setActiveLeagueTournamentId(undefined);
  };

  const { data: apiSoccerLeagues, isLoading: soccerLoading, isFetchingNextPage: soccerFetchingNext, hasNextPage: soccerHasNext, fetchNextPage: soccerFetchNext } = useSoccerHighlights(activeSport === "Soccer" ? activeLeagueTournamentId : undefined, activeFilter);
  
  const { data: apiBBLeagues, isLoading: bbLoading, isFetchingNextPage: bbFetchingNext, hasNextPage: bbHasNext, fetchNextPage: bbFetchNext } = useSportHighlights(2, twoWayOdds, activeSport === "Basketball" ? activeLeagueTournamentId : undefined, activeSport === "Basketball", activeFilter);
  
  const { data: apiCricketLeagues, isLoading: cricketLoading, isFetchingNextPage: cricketFetchingNext, hasNextPage: cricketHasNext, fetchNextPage: cricketFetchNext } = useSportHighlights(21, threeWayOdds, activeSport === "Cricket" ? activeLeagueTournamentId : undefined, activeSport === "Cricket", activeFilter);
  
  const { data: apiTennisLeagues, isLoading: tennisLoading, isFetchingNextPage: tennisFetchingNext, hasNextPage: tennisHasNext, fetchNextPage: tennisFetchNext } = useSportHighlights(5, twoWayOdds, activeSport === "Tennis" ? activeLeagueTournamentId : undefined, activeSport === "Tennis", activeFilter);

  const sentinelRef = useRef<HTMLDivElement>(null);

  // Resolve active sport data
  const sportDataMap: Record<string, { leagues: any[]; loading: boolean; fetchingNext: boolean; hasNext: boolean; fetchNext: () => void }> = {
    Soccer: { leagues: apiSoccerLeagues || [], loading: soccerLoading, fetchingNext: soccerFetchingNext, hasNext: !!soccerHasNext, fetchNext: soccerFetchNext },
    Basketball: { leagues: apiBBLeagues || [], loading: bbLoading, fetchingNext: bbFetchingNext, hasNext: !!bbHasNext, fetchNext: bbFetchNext },
    Cricket: { leagues: apiCricketLeagues || [], loading: cricketLoading, fetchingNext: cricketFetchingNext, hasNext: !!cricketHasNext, fetchNext: cricketFetchNext },
    Tennis: { leagues: apiTennisLeagues || [], loading: tennisLoading, fetchingNext: tennisFetchingNext, hasNext: !!tennisHasNext, fetchNext: tennisFetchNext },
  };

  const current = sportDataMap[activeSport] || sportDataMap.Soccer;
  const leagues = current.leagues;
  const isLoading = current.loading;
  const isFetchingNextPage = current.fetchingNext;
  const hasNextPage = current.hasNext;
  const fetchNextPage = current.fetchNext;
  const headers = sportHeaders[activeSport] || matchHeaders;

  const [allLeagues, setAllLeagues] = useState<{ league: string; flag: string; country: string; tournamentId?: number }[]>([]);
  const allLeaguesKey = leagues?.map((l: any) => l.league).join(",") || "";

  useEffect(() => {
    if (!activeLeagueTournamentId && leagues && leagues.length > 0) {
      setAllLeagues(leagues.map((l: any) => ({ league: l.league, flag: l.flag, country: l.country || "", tournamentId: l.tournamentId })));
    }
  }, [allLeaguesKey, activeLeagueTournamentId, activeSport, activeFilter]);

  const handleLeagueChange = (leagueName: string | null) => {
    setActiveLeague(leagueName);
    if (leagueName) {
      const found = allLeagues.find(l => l.league === leagueName);
      setActiveLeagueTournamentId(found?.tournamentId);
    } else {
      setActiveLeagueTournamentId(undefined);
    }
  };

  const handleSportChange = (sport: string) => {
    setActiveSport(sport);
    setActiveLeague(null);
    setActiveLeagueTournamentId(undefined);
  };

  const handleObserver = useCallback(
    (entries: IntersectionObserverEntry[]) => {
      const [entry] = entries;
      if (entry.isIntersecting && hasNextPage && !isFetchingNextPage) {
        fetchNextPage();
      }
    },
    [hasNextPage, isFetchingNextPage, fetchNextPage]
  );

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(handleObserver, { rootMargin: "400px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [handleObserver]);

  return (
    <>
      <SiteHeader />
      <div className={`min-h-screen pt-[58px] md:pt-[72px] ${isMobile ? "pb-16" : "grid grid-cols-[200px_1fr_300px]"}`}>
        {!isMobile && <LeftSidebar activeSport={activeSport} onSportChange={handleSportChange} />}

        <main className="pt-2 pb-3 px-0 md:p-3 overflow-x-hidden">
          <HeroSlide />
          <LeagueFilterBar
            leagues={allLeagues.length > 0 ? allLeagues : leagues}
            activeLeague={activeLeague}
            onLeagueChange={handleLeagueChange}
            activeFilter={activeFilter}
            onFilterChange={handleFilterChange}
          />
          {activeSport === "Soccer" && activeFilter === "all" && <TopMatchCards />}

          <div className="mt-1">
            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="space-y-1">
                    <Skeleton className="h-8 w-full" />
                    <Skeleton className="h-14 w-full" />
                    <Skeleton className="h-14 w-full" />
                  </div>
                ))}
              </div>
            ) : (
              leagues.map((l: any) => (
                <MatchTable
                  key={l.league}
                  league={l.league}
                  flag={l.flag}
                  headers={headers}
                  matches={l.matches}
                  tournamentId={l.tournamentId}
                  country={l.country}
                  sportId={activeSport === "Soccer" ? 1 : activeSport === "Basketball" ? 2 : activeSport === "Cricket" ? 21 : 5}
                />
              ))
            )}

            <div ref={sentinelRef} className="py-4 flex justify-center">
              {isFetchingNextPage && (
                <div className="flex items-center gap-2 text-muted-foreground text-sm">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading more matches...
                </div>
              )}
              {!hasNextPage && !isLoading && leagues && leagues.length > 0 && (
                <span className="text-muted-foreground text-xs">All matches loaded</span>
              )}
            </div>
          </div>
        </main>

        {!isMobile && <BetSlip />}
      </div>

      {isMobile && (
        <>
          <BottomNav onOpenBetSlip={() => setBetSlipOpen(true)} onOpenSports={() => setSportsOpen(true)} />
          <MobileBetSlipDrawer open={betSlipOpen} onClose={() => setBetSlipOpen(false)} />
          <MobileSportsDrawer open={sportsOpen} onClose={() => setSportsOpen(false)} activeSport={activeSport} onSportChange={handleSportChange} />
        </>
      )}
    </>
  );
};

export default Index;
