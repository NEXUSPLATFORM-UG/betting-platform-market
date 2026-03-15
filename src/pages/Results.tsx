/**
 * Results & Fixtures
 * ------------------
 * Reads from the Firestore `match_results` collection in real time.
 * The global matchSync service (started in App.tsx) keeps this collection
 * fresh every 2 seconds. Firestore offline persistence means the page
 * works even when the user has no network — the cached data is served
 * instantly and synced as soon as connectivity is restored.
 *
 * All users see the exact same data at the same time.
 */

import { useState, useEffect } from "react";
import SiteHeader from "@/components/SiteHeader";
import BottomNav from "@/components/BottomNav";
import { useIsMobile } from "@/hooks/use-mobile";
import { db } from "@/lib/firebase";
import { collection, onSnapshot } from "firebase/firestore";
import { RefreshCw, Trophy, Zap, Clock, CheckCircle2, ChevronDown, ChevronUp } from "lucide-react";
import type { SyncedMatch } from "@/services/matchSync";

const SPORTS = [
  { id: 0,  label: "All",        icon: "🏆" },
  { id: 1,  label: "Soccer",     icon: "⚽" },
  { id: 2,  label: "Basketball", icon: "🏀" },
  { id: 5,  label: "Tennis",     icon: "🎾" },
  { id: 21, label: "Cricket",    icon: "🏏" },
];

const STATUS_FILTERS = [
  { value: "all",      label: "All",      icon: <Trophy size={13} /> },
  { value: "live",     label: "Live",     icon: <Zap size={13} /> },
  { value: "upcoming", label: "Upcoming", icon: <Clock size={13} /> },
  { value: "ended",    label: "Ended",    icon: <CheckCircle2 size={13} /> },
];

function formatDate(dateStr: string): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function MatchRow({ match }: { match: SyncedMatch }) {
  const isEnd = match.statusCategory === "ended";
  const isLv = match.statusCategory === "live";

  return (
    <div className="flex items-center gap-2 px-3 py-2.5 border-b border-border last:border-0 hover:bg-muted/30 transition-colors">
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] md:text-xs font-semibold text-foreground truncate">{match.homeTeam}</span>
          {(isEnd || isLv) && (
            <span className={`text-[14px] font-black tabular-nums flex-shrink-0 ${isLv ? "text-live" : "text-foreground"}`}>
              {match.homeScore}
            </span>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 mt-0.5">
          <span className="text-[11px] md:text-xs font-semibold text-foreground truncate">{match.awayTeam}</span>
          {(isEnd || isLv) && (
            <span className={`text-[14px] font-black tabular-nums flex-shrink-0 ${isLv ? "text-live" : "text-foreground"}`}>
              {match.awayScore}
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-col items-end gap-0.5 flex-shrink-0 min-w-[68px] text-right">
        {isLv ? (
          <span className="text-[9px] font-black uppercase text-live animate-pulse flex items-center gap-0.5">
            <Zap size={9} /> LIVE
          </span>
        ) : isEnd ? (
          <span className="text-[9px] font-bold text-muted-foreground uppercase">FT</span>
        ) : (
          <span className="text-[9px] text-muted-foreground leading-tight">{formatDate(match.date)}</span>
        )}
        <span
          className="text-[8px] px-1.5 py-0.5 rounded-full font-bold mt-0.5"
          style={{
            background: isLv ? "rgba(239,68,68,0.12)" : isEnd ? "rgba(100,116,139,0.10)" : "rgba(234,179,8,0.10)",
            color: isLv ? "#ef4444" : isEnd ? "#94a3b8" : "#ca8a04",
          }}
        >
          {isLv ? "In Play" : isEnd ? "Ended" : "Upcoming"}
        </span>
        <span className="text-[8px] text-muted-foreground opacity-50 mt-0.5">
          {match.sportIcon} {match.sportLabel}
        </span>
      </div>
    </div>
  );
}

function LeagueGroup({ country, league, matches }: { country: string; league: string; matches: SyncedMatch[] }) {
  const [open, setOpen] = useState(true);
  const hasLive = matches.some(m => m.statusCategory === "live");
  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden mb-2">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-3 py-2 bg-secondary/60 hover:bg-secondary/90 transition-colors"
      >
        <span className="flex items-center gap-1.5 truncate">
          {hasLive && <span className="w-1.5 h-1.5 rounded-full bg-live animate-pulse flex-shrink-0" />}
          <span className="text-[10px] md:text-xs font-bold text-secondary-foreground truncate">
            {country} — {league}
          </span>
        </span>
        <div className="flex items-center gap-2 flex-shrink-0 ml-2">
          <span className="text-[9px] text-muted-foreground">{matches.length}</span>
          {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        </div>
      </button>
      {open && (
        <div>
          {matches.map(m => <MatchRow key={m.matchId} match={m} />)}
        </div>
      )}
    </div>
  );
}

const Results = () => {
  const isMobile = useIsMobile();
  const [sportFilter, setSportFilter] = useState(0);
  const [statusFilter, setStatusFilter] = useState("all");
  const [matches, setMatches] = useState<SyncedMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Real-time Firestore listener — works offline due to offline persistence
  useEffect(() => {
    const colRef = collection(db, "match_results");
    const unsub = onSnapshot(
      colRef,
      { includeMetadataChanges: false },
      (snap) => {
        const data = snap.docs.map(d => d.data() as SyncedMatch);
        setMatches(data);
        setLastUpdated(new Date());
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return unsub;
  }, []);

  // Filtered view
  const filtered = matches.filter(m => {
    const sportOk = sportFilter === 0 || m.sportId === sportFilter;
    const statusOk = statusFilter === "all" || m.statusCategory === statusFilter;
    return sportOk && statusOk;
  });

  // Group by country+league, live groups first
  const grouped: Record<string, SyncedMatch[]> = {};
  for (const m of filtered) {
    const key = `${m.country}|||${m.league}`;
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(m);
  }
  const groupKeys = Object.keys(grouped).sort((a, b) => {
    const rank = (g: SyncedMatch[]) =>
      g.some(m => m.statusCategory === "live") ? 0 :
      g.some(m => m.statusCategory === "upcoming") ? 1 : 2;
    return rank(grouped[a]) - rank(grouped[b]);
  });

  const inSport = (sportId: number) => matches.filter(m => sportId === 0 || m.sportId === sportId);
  const liveCt     = inSport(sportFilter).filter(m => m.statusCategory === "live").length;
  const upcomingCt = inSport(sportFilter).filter(m => m.statusCategory === "upcoming").length;
  const endedCt    = inSport(sportFilter).filter(m => m.statusCategory === "ended").length;
  const allCt      = inSport(sportFilter).length;

  return (
    <>
      <SiteHeader />
      <div className={`min-h-screen pt-[58px] md:pt-[72px] ${isMobile ? "pb-16" : ""} bg-background`}>

        {/* Header bar */}
        <div className="bg-primary px-3 py-2.5 md:px-6 md:py-3">
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-xl bg-accent/20 flex items-center justify-center shrink-0">
                <Trophy className="w-3.5 h-3.5 text-accent" />
              </div>
              <div>
                <h1 className="text-[13px] md:text-lg font-extrabold text-primary-foreground leading-tight">
                  Results & Fixtures
                </h1>
                <p className="text-[8px] md:text-[9px] text-primary-foreground/50 leading-tight">
                  {lastUpdated
                    ? `Live · updated ${lastUpdated.toLocaleTimeString()}`
                    : "Connecting to live data…"}
                </p>
              </div>
            </div>
            {/* Live pulse indicator */}
            {liveCt > 0 && (
              <div className="flex items-center gap-1.5 text-live">
                <span className="w-2 h-2 rounded-full bg-live animate-pulse" />
                <span className="text-[10px] font-black">{liveCt} LIVE</span>
              </div>
            )}
          </div>
        </div>

        {/* Sport tabs */}
        <div className="bg-card border-b border-border sticky top-[58px] md:top-[72px] z-10">
          <div className="max-w-4xl mx-auto flex overflow-x-auto scrollbar-none">
            {SPORTS.map(sport => (
              <button
                key={sport.id}
                onClick={() => setSportFilter(sport.id)}
                className={`flex items-center gap-1.5 px-3 py-2.5 text-[10px] md:text-xs font-bold whitespace-nowrap transition-colors flex-shrink-0 border-b-2 ${
                  sportFilter === sport.id
                    ? "border-accent text-accent"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>{sport.icon}</span>
                {sport.label}
              </button>
            ))}
          </div>
        </div>

        {/* Status filter row */}
        <div className="bg-background border-b border-border sticky top-[97px] md:top-[111px] z-10">
          <div className="max-w-4xl mx-auto flex items-center gap-1.5 px-2 py-1.5 overflow-x-auto scrollbar-none">
            {STATUS_FILTERS.map(sf => {
              const count = sf.value === "live" ? liveCt : sf.value === "upcoming" ? upcomingCt : sf.value === "ended" ? endedCt : allCt;
              return (
                <button
                  key={sf.value}
                  onClick={() => setStatusFilter(sf.value)}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[9px] md:text-[10px] font-bold transition-colors flex-shrink-0 ${
                    statusFilter === sf.value
                      ? "bg-accent text-accent-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {sf.icon}
                  {sf.label}
                  <span className="opacity-60">({count})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Match list */}
        <div className="max-w-4xl mx-auto px-2 md:px-6 py-3">
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <Trophy className="w-10 h-10 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">No matches available</p>
          </div>
        </div>

      </div>
      {isMobile && <BottomNav onOpenBetSlip={() => {}} onOpenSports={() => {}} />}
    </>
  );
};

export default Results;
